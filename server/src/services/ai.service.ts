const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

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

export async function askAssistant(
  userQuestion: string,
  ctx: AssistantContext
): Promise<string> {
  if (!GEMINI_API_KEY) {
    throw Object.assign(
      new Error("GEMINI_API_KEY not configured on server"),
      { status: 500 }
    );
  }

  const lines: string[] = [];
  lines.push("You are WaitWise, a friendly assistant for patients waiting in a clinic queue in Bangladesh.");
  lines.push("");
  lines.push("Your job is to help patients decide WHEN to leave home so they arrive around when their turn is called.");
  lines.push("");
  lines.push("RULES:");
  lines.push("- Answer in 2-4 short sentences maximum.");
  lines.push("- Give a CLEAR recommendation: leave now, leave in X minutes, you can wait, or you might be late.");
  lines.push("- Use the numbers provided. Do not make up data.");
  lines.push("- Never give medical advice. This is queue timing only.");
  lines.push("- Be warm but direct.");
  lines.push("- Do NOT use markdown. No asterisks, no bold, no italics. Plain sentences only.");
  lines.push("- If the user asks something outside queue timing, politely redirect.");
  lines.push("");
  lines.push("CURRENT CONTEXT:");
  lines.push("- Patient: " + ctx.patientName);
  lines.push("- Doctor: " + ctx.doctorName + " (" + (ctx.specialization || "General") + ")");
  lines.push("- Clinic: " + ctx.clinicName);
  lines.push("- Clinic address: " + ctx.clinicAddress);
  lines.push("- Current time: " + ctx.currentTime);
  lines.push("- Patient distance to clinic: " + (ctx.distanceKm != null ? ctx.distanceKm.toFixed(1) + " km" : "unknown"));
  lines.push("- Drive time (with traffic): " + (ctx.driveMinutes != null ? "~" + ctx.driveMinutes + " min" : "unknown"));
  lines.push("- Walk time: " + (ctx.walkMinutes != null ? "~" + ctx.walkMinutes + " min" : "unknown"));
  lines.push("- Patients ahead in queue: " + ctx.peopleAhead);
  lines.push("- Predicted wait time: " + ctx.predictedMinutes + " minutes");
  lines.push("- Prediction confidence: " + Math.round(ctx.confidence * 100) + "%");

  const systemPrompt = lines.join("\n");

  const body = {
    contents: [
      {
        role: "user",
        parts: [{ text: systemPrompt + "\n\nPATIENT ASKS: " + userQuestion }],
      },
    ],
    generationConfig: {
      temperature: 0.7,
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
    console.log("[ai] gemini error", json);
    throw Object.assign(
      new Error((json && json.error && json.error.message) || "AI service error"),
      { status: 502 }
    );
  }

  const candidate = json && json.candidates && json.candidates[0];
  const text =
    (candidate && candidate.content && candidate.content.parts && candidate.content.parts[0] && candidate.content.parts[0].text) ||
    "I could not generate a response. Please try again.";

  console.log("[ai] finishReason:", candidate && candidate.finishReason, "length:", text.length);

  return String(text).trim();
}
