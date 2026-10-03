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
  ctx: AssistantContext
): Promise<string> {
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
    const err: any = new Error(
      (json && json.error && json.error.message) || "AI service error"
    );
    err.status = res.status;
    throw err;
  }

  const candidate = json && json.candidates && json.candidates[0];
  const text =
    (candidate &&
      candidate.content &&
      candidate.content.parts &&
      candidate.content.parts[0] &&
      candidate.content.parts[0].text) ||
    "I could not generate a response. Please try again.";

  console.log("[ai] finishReason:", candidate && candidate.finishReason, "length:", text.length);

  return String(text).trim();
}

function ruleBasedFallback(userQuestion: string, ctx: AssistantContext): string {
  const ahead = ctx.peopleAhead;
  const wait = ctx.predictedMinutes;
  const drive = ctx.driveMinutes;

  const parts: string[] = [];

  if (ahead === 0) {
    parts.push("You are next in the queue.");
  } else {
    parts.push("There are " + ahead + " patients ahead of you.");
  }

  if (wait > 0) {
    parts.push("Expected wait is about " + wait + " minutes.");
  }

  if (drive != null) {
    const buffer = Math.max(0, wait - drive - 5);
    if (buffer <= 5) {
      parts.push("You should leave now to arrive on time.");
    } else {
      parts.push("You can leave home in about " + buffer + " minutes and still arrive on time.");
    }
  } else {
    parts.push("Check the queue status again shortly.");
  }

  return parts.join(" ");
}

export async function askAssistant(
  userQuestion: string,
  ctx: AssistantContext
): Promise<string> {
  if (!GEMINI_API_KEY) {
    return ruleBasedFallback(userQuestion, ctx);
  }

  // Try up to 3 times for 503 / high-demand errors
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await callGemini(userQuestion, ctx);
    } catch (err: any) {
      const is503 = err && err.status === 503;
      console.log("[ai] attempt " + attempt + " failed:", err && err.message);

      if (is503 && attempt < 3) {
        // Wait before retrying: 1.5s, 3s
        await new Promise((r) => setTimeout(r, attempt * 1500));
        continue;
      }

      // On the last attempt, or non-retryable error, fall back
      if (is503) {
        console.log("[ai] falling back to rule-based answer");
        return ruleBasedFallback(userQuestion, ctx);
      }

      throw Object.assign(err, { status: 502 });
    }
  }

  return ruleBasedFallback(userQuestion, ctx);
}
