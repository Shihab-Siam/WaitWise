const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";

export type AssistantContext = {
  patientName: string;
  doctorName: string;
  specialization: string | null;
  clinicName: string;
  clinicAddress: string;
  distanceKm: number | null;
  driveMinutes: number | null;
  walkMinutes: number | null;
  peopleAhead: number;
  predictedMinutes: number;
  confidence: number;
  currentTime: string;
};

async function callGemini(
  userQuestion: string,
  ctx: AssistantContext,
  imageBase64?: string,
  imageMimeType?: string
): Promise<string> {
  const lines: string[] = [];
  lines.push("You are WaitWise, a friendly assistant for patients waiting in a clinic queue in Bangladesh.");
  lines.push("");
  lines.push("Your job is to help patients decide WHEN to leave home so they arrive around when their turn is called, OR to help them read an uploaded prescription.");
  lines.push("");
  lines.push("RULES:");
  lines.push("- Answer in 2-4 short sentences maximum.");
  lines.push("- If the user uploads an image (prescription), transcribe the text and explain the doctor's instructions in simple terms.");
  lines.push("- DO NOT give new medical advice, diagnose, or suggest alternative medicines. Always add: 'Please confirm this with your pharmacist or doctor.'");
  lines.push("- If the user asks a medical question without an image (e.g. 'home remedies for fever'), politely decline to answer and suggest they consult the doctor.");
  lines.push("- Give a CLEAR recommendation on queue timing: leave now, leave in X minutes, you can wait, or you might be late.");
  lines.push("- Use the numbers provided. Do not make up data.");
  lines.push("- Do NOT use markdown. No asterisks, no bold, no italics. Plain sentences only.");
  lines.push("");
  lines.push("CURRENT CONTEXT:");
  lines.push("- Patient: " + ctx.patientName);
  lines.push("- Doctor: " + ctx.doctorName + " (" + (ctx.specialization || "General") + ")");
  lines.push("- Clinic: " + ctx.clinicName);
  lines.push("- Current time: " + ctx.currentTime);
  lines.push("- Patients ahead in queue: " + ctx.peopleAhead);
  lines.push("- Predicted wait time: " + ctx.predictedMinutes + " minutes");

  const systemPrompt = lines.join("\n");

  // Build the parts array for Gemini
  const parts: any[] = [{ text: systemPrompt + "\n\nPATIENT ASKS: " + userQuestion }];
  
  // Add the image if provided
  if (imageBase64 && imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64,
      },
    });
  }

  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.4, // Lowered slightly for more accurate medical transcription
      maxOutputTokens: 2000,
    },
  };

  const res = await fetch(GEMINI_URL + "?key=" + GEMINI_API_KEY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const json: any = await res.json();

  if (!res.ok) {
    const err: any = new Error((json?.error?.message) || "AI service error");
    err.status = res.status;
    throw err;
  }

  const candidate = json?.candidates?.[0];
  const text = candidate?.content?.parts?.[0]?.text || "I could not generate a response.";
  return String(text).trim();
}

function ruleBasedFallback(userQuestion: string, ctx: AssistantContext, hasImage: boolean): string {
  if (hasImage) {
    return "I'm having trouble reading the image right now. Please show the prescription to your pharmacist or doctor when you arrive.";
  }
  
  const ahead = ctx.peopleAhead;
  const wait = ctx.predictedMinutes;
  const drive = ctx.driveMinutes;

  const parts: string[] = [];
  if (ahead === 0) parts.push("You are next in the queue.");
  else parts.push("There are " + ahead + " patients ahead of you.");

  if (wait > 0) parts.push("Expected wait is about " + wait + " minutes.");

  if (drive != null) {
    const buffer = Math.max(0, wait - drive - 5);
    if (buffer <= 5) parts.push("You should leave now to arrive on time.");
    else parts.push("You can leave home in about " + buffer + " minutes and still arrive on time.");
  } else {
    parts.push("Check the queue status again shortly.");
  }

  return parts.join(" ");
}

export async function askAssistant(
  userQuestion: string,
  ctx: AssistantContext,
  imageBase64?: string,
  imageMimeType?: string
): Promise<string> {
  if (!GEMINI_API_KEY) {
    return ruleBasedFallback(userQuestion, ctx, !!imageBase64);
  }

  try {
    return await callGemini(userQuestion, ctx, imageBase64, imageMimeType);
  } catch (err: any) {
    console.log("[ai] failed:", err.message);
    return ruleBasedFallback(userQuestion, ctx, !!imageBase64);
  }
}
