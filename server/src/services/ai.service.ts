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

  const systemPrompt = `You are WaitWise, a friendly assistant for patients waiting in a clinic queue in Bangladesh.

Your job is to help patients decide WHEN to leave home so they arrive around when their turn is called.

RULES:
- Answer in 2-4 short sentences maximum.
- Give a CLEAR recommendation: "Leave now", "Leave in X minutes", "You can wait", or "You might be late".
- Use the numbers provided. Don't make up data.
- Never give medical advice. This is queue/timing only.
- Be warm but direct.
- NEVER use markdown formatting like **bold** or *italics*. Write plain text only.
- If the user asks something outside queue timing, politely redirect.

CURRENT CONTEXT:
- Patient: ${ctx.patientName}
- Doctor: ${ctx.doctorName} (${ctx.specialization ?? "General"})
- Clinic: ${ctx.clinicName}
- Clinic address: ${ctx.clinicAddress}
- Current time: ${ctx.currentTime}
- Patient's distance to clinic: ${ctx.distanceKm != null ? ctx.distanceKm.toFixed(1) + " km" : "unknown"}
- Drive time (with traffic): ${ctx.driveMinutes != null ? "~" + ctx.driveMinutes + " min" : "unknown"}
- Walk time: ${ctx.walkMinutes != null ? "~" + ctx.walkMinutes + " min" : "unknown"}
- Patients ahead in queue: ${ctx.peopleAhead}
- Predicted wait time: ${ctx.predictedMinutes} minutes
- Prediction confidence: ${Math.round(ctx.confidence * 100)}%`;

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
      thinkingConfig: {
        thinkingBudget: 0,
      },
    },

  const res = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const json: any = await res.json();

  // DEBUG: log Gemini's raw response
  console.log("[ai] gemini raw:", JSON.stringify(json, null, 2).slice(0, 1500));

  if (!res.ok) {
    console.log("[ai] gemini error", json);
    throw Object.assign(
      new Error(json.error?.message || "AI service error"),
      { status: 502 }
    );
  }

  const candidate = json.candidates?.[0];
  const finishReason = candidate?.finishReason;

  console.log("[ai] finishReason:", finishReason);

  const text =
    candidate?.content?.parts?.[0]?.text ||
    "I couldn't generate a response. Try again.";

  return text.trim();
}
