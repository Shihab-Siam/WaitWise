const GEMINI_API_KEY = () => process.env.GEMINI_API_KEY;

const GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
] as const;

const GEMINI_API_BASE =
  "https://generativelanguage.googleapis.com/v1beta/models";

const REQUEST_TIMEOUT_MS = 25000;
const PRIMARY_RETRY_DELAY_MS = 1000;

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
  appointmentIsFuture: boolean;
  appointmentMinutesUntil: number;
  appointmentTimeLabel: string | null;
};

export type AssistantHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

type GeminiError = Error & {
  status?: number;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toEnglishDigits(value: string): string {
  const bengaliDigits = "০১২৩৪৫৬৭৮৯";

  return value.replace(/[০-৯]/g, (digit) =>
    String(bengaliDigits.indexOf(digit))
  );
}

function toBengaliDigits(value: string): string {
  return value.replace(/\d/g, (digit) =>
    "০১২৩৪৫৬৭৮৯"[Number(digit)]
  );
}

function formatDuration(
  minutes: number,
  language: "en" | "bn" = "en"
): string {
  const safeMinutes = Math.max(0, Math.round(minutes));

  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;

  if (language === "bn") {
    const parts: string[] = [];

    if (hours > 0) {
      parts.push(`${toBengaliDigits(String(hours))} ঘণ্টা`);
    }

    if (mins > 0 || hours === 0) {
      parts.push(`${toBengaliDigits(String(mins))} মিনিট`);
    }

    return parts.join(" ");
  }

  if (hours > 0 && mins > 0) {
    return `${hours} hours and ${mins} minutes`;
  }

  if (hours > 0) return `${hours} hours`;

  return `${mins} minutes`;
}

function isDepartureQuestion(question: string): boolean {
  const q = question.toLowerCase().trim();

  const english =
    /\b(when|what time|should i|can i|do i need|how soon)\b.*\b(leave|head out|hed out|depart|start|go|travel)\b/i.test(
      q
    ) ||
    /\b(when should i head out|when should i leave|time to leave|when to leave|should i go now|should i leave now)\b/i.test(
      q
    );

  const bengali =
    /(কখন.*(বের হব|রওনা|যাব|যেতে হবে)|এখন.*যাব|কখন.*যাওয়া উচিত|কখন.*যাওয়া উচিত)/u.test(
      q
    );

  return english || bengali;
}

/**
 * Recognizes when the previous assistant message asked
 * how long the patient's journey to the clinic takes.
 *
 * Works with English and Bengali conversations.
 */
function assistantAskedForTravelTime(
  history: AssistantHistoryMessage[]
): boolean {
  const lastAssistantMessage = [...history]
    .reverse()
    .find((message) => message.role === "assistant");

  if (!lastAssistantMessage) return false;

  const text = lastAssistantMessage.content.toLowerCase();

  const english =
    /(how long|how much time|travel time|journey time|drive time|takes you|takes to reach|time.*reach)/i.test(
      text
    ) &&
    /(travel|journey|clinic|reach|drive|trip|get there)/i.test(text);

  const bengali =
    /(যাত্রায়|যাত্রায়|যেতে|পৌঁছাতে|পৌছাতে|ক্লিনিকে|ক্লিনিক পর্যন্ত)/u.test(
      text
    ) &&
    /(কতক্ষণ|কত সময়|কত সময়|কত মিনিট|কত ঘণ্টা|কত ঘন্টা)/u.test(
      text
    );

  return english || bengali;
}

/**
 * Parses English and Bengali travel durations.
 *
 * Examples:
 * 24 minutes
 * 1 hour 20 minutes
 * 24 mins
 * ২৪ মিনিট
 * ১ ঘণ্টা ২০ মিনিট
 * আধা ঘণ্টা
 * দেড় ঘণ্টা
 */
function parseTravelDuration(question: string): number | null {
  let text = toEnglishDigits(question.toLowerCase().trim());

  text = text.replace(/[।,!;]+/g, " ").trim();

  if (
    /half an hour|half hour|আধা ঘণ্টা|আধা ঘন্টা|আধাঘণ্টা|আধাঘন্টা/u.test(
      text
    )
  ) {
    return 30;
  }

  if (/দেড় ঘণ্টা|দেড় ঘণ্টা|দেড় ঘন্টা|দেড় ঘন্টা/u.test(text)) {
    return 90;
  }

  if (/সাড়ে এক ঘণ্টা|সাড়ে এক ঘণ্টা|সাড়ে এক ঘন্টা|সাড়ে এক ঘন্টা/u.test(text)) {
    return 90;
  }

  const hours = text.match(
    /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ঘণ্টা|ঘন্টা|ঘণ্টার|ঘন্টার)/u
  );

  const minutes = text.match(
    /(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|min|মিনিট|মিনিটের)/u
  );

  if (hours || minutes) {
    const total =
      (hours ? Number(hours[1]) * 60 : 0) +
      (minutes ? Number(minutes[1]) : 0);

    return Number.isFinite(total) &&
      total > 0 &&
      total <= 1440
      ? Math.ceil(total)
      : null;
  }

  // English number words.
  if (/\bone hour\b/.test(text)) return 60;

  // A bare number is accepted only when the assistant
  // explicitly asked for the travel duration.
  const bareNumber = text.match(
    /^(?:about|approximately|প্রায়|প্রায়)?\s*(\d{1,3})$/
  );

  if (bareNumber) {
    const value = Number(bareNumber[1]);

    return value > 0 && value <= 1440 ? value : null;
  }

  return null;
}

function futureAppointmentDepartureAnswer(
  ctx: AssistantContext,
  language: "en" | "bn"
): string {
  const until = ctx.appointmentMinutesUntil;
  const travel = ctx.driveMinutes;

  if (travel == null || !Number.isFinite(travel) || travel < 0) {
    if (language === "bn") {
      return `আপনার অ্যাপয়েন্টমেন্ট ${formatDuration(until, "bn")} পরে, সময় ${ctx.appointmentTimeLabel ?? "নির্ধারিত সময়ে"}। আপনার ক্লিনিকে পৌঁছাতে কতক্ষণ লাগে তা জানালে ১৫ মিনিট আগে পৌঁছানোর জন্য কখন রওনা হওয়া উচিত তা হিসাব করে দিতে পারব।`;
    }

    return `Your appointment is in ${formatDuration(until)}, at ${ctx.appointmentTimeLabel ?? "the scheduled time"}. How long does your journey to the clinic usually take? I'll calculate when you should leave so you can arrive 15 minutes early.`;
  }

  const arrivalBuffer = 15;
  const leaveIn = until - travel - arrivalBuffer;

  if (language === "bn") {
    if (leaveIn > 0) {
      return `আপনার অ্যাপয়েন্টমেন্ট ${formatDuration(until, "bn")} পরে, সময় ${ctx.appointmentTimeLabel ?? "নির্ধারিত সময়ে"}। আপনার যাত্রায় প্রায় ${formatDuration(travel, "bn")} লাগবে। ১৫ মিনিট আগে পৌঁছানোর জন্য আপনি প্রায় ${formatDuration(leaveIn, "bn")} পরে রওনা হতে পারেন।`;
    }

    return `আপনার অ্যাপয়েন্টমেন্ট ${formatDuration(until, "bn")} পরে, কিন্তু যাত্রায় প্রায় ${formatDuration(travel, "bn")} লাগবে। ১৫ মিনিট আগে পৌঁছানোর জন্য রওনা হওয়ার সময় ইতিমধ্যে চলে এসেছে। দেরি এড়াতে এখনই রওনা দিন।`;
  }

  if (leaveIn > 0) {
    return `Your appointment is in ${formatDuration(until)}, at ${ctx.appointmentTimeLabel ?? "the scheduled time"}. Your journey takes approximately ${formatDuration(travel)}. To arrive 15 minutes early, you should leave in about ${formatDuration(leaveIn)}.`;
  }

  return `Your appointment is in ${formatDuration(until)}, at ${ctx.appointmentTimeLabel ?? "the scheduled time"}, and your journey takes approximately ${formatDuration(travel)}. The recommended departure time has already arrived. Leave now to avoid being late.`;
}

function buildSystemPrompt(
  ctx: AssistantContext,
  language: "en" | "bn",
  hasImage: boolean
): string {
  return [
    "You are WaitWise, a friendly assistant for patients in Bangladesh.",

    language === "bn"
      ? "Always respond in natural, clear Bengali."
      : "Always respond in natural, clear English.",

    "Understand informal, misspelled and incomplete questions.",
    "Use the conversation history to understand follow-up messages.",
    "Understand English and Bengali, including mixed-language messages.",
    "Never invent appointment, queue, travel or clinic information.",
    "Never confuse a future appointment with an active queue.",
    "If appointmentIsFuture is YES, the patient is NOT currently next in the queue.",
    "For future appointments, use the supplied appointment countdown.",
    "Never give a queue position for a future appointment.",
    "Do not diagnose or prescribe medicines.",
    "Do not recommend alternative medicines.",
    "For prescriptions, explain only what can actually be read.",
    "Never guess unclear medicine names, strengths, doses or instructions.",
    "If a medicine name or dose is uncertain, explicitly mark it as uncertain.",
    "Ask the patient to confirm unclear prescription details with their doctor or pharmacist.",
    "Never tell a patient to take an uncertain medicine or dose.",
    "Use readable, helpful answers.",
    "Prescription explanations may be longer than ordinary answers.",
    "Do not use markdown formatting.",

    hasImage
      ? [
          "",
          "PRESCRIPTION IMAGE INSTRUCTIONS:",
          "Carefully inspect the attached image.",
          "Read only visible information.",
          "Explain the prescription in simple language.",
          "Separate clearly readable information from uncertain information.",
          "Do not invent medicine names or doses.",
          "If the image is blurry or unreadable, say exactly which parts cannot be read.",
          "If it is not a prescription, identify that honestly.",
          "Do not provide a diagnosis or change the doctor's instructions.",
        ].join("\n")
      : "",

    "",
    "PATIENT CONTEXT:",
    `Patient: ${ctx.patientName}`,
    `Doctor: ${ctx.doctorName}`,
    `Specialization: ${ctx.specialization ?? "Unknown"}`,
    `Clinic: ${ctx.clinicName}`,
    `Clinic address: ${ctx.clinicAddress}`,
    `Current Bangladesh time: ${ctx.currentTime}`,
    `Future appointment: ${ctx.appointmentIsFuture ? "YES" : "NO"}`,
    `Minutes until appointment: ${ctx.appointmentMinutesUntil}`,
    `Appointment time: ${ctx.appointmentTimeLabel ?? "Unknown"}`,
    `Patients ahead in queue: ${ctx.peopleAhead}`,
    `Estimated queue wait: ${ctx.predictedMinutes} minutes`,
    `Travel duration supplied by patient or route: ${ctx.driveMinutes ?? "Unknown"}`,
    "",
    "For a future appointment, never say the patient is currently next in the queue.",
    "If the patient gives their travel duration, calculate when they should leave.",
    "The recommended arrival buffer is 15 minutes.",
  ].join("\n");
}

function isRetryableError(error: GeminiError): boolean {
  const status = error.status;

  if (!status) {
    // Network errors and request timeouts.
    return true;
  }

  return (
    status === 408 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

async function callSingleGeminiModel(
  model: string,
  apiKey: string,
  contents: any[],
  systemPrompt: string
): Promise<string> {
  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const res = await fetch(
      `${GEMINI_API_BASE}/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents,
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 2500,
          },
        }),
        signal: controller.signal,
      }
    );

    const json: any = await res.json().catch(() => ({}));

    if (!res.ok) {
      const error: GeminiError = new Error(
        json?.error?.message ||
          `Gemini HTTP ${res.status}`
      );

      error.status = res.status;

      throw error;
    }

    const candidate = json?.candidates?.[0];

    const response = candidate?.content?.parts
      ?.map((part: any) => part.text || "")
      .join("")
      .trim();

    if (!response) {
      const reason =
        candidate?.finishReason ||
        json?.promptFeedback?.blockReason ||
        "Unknown reason";

      throw new Error(
        `Gemini returned no usable text. Reason: ${reason}`
      );
    }

    return response;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Model failover:
 *
 * 1. Primary model.
 * 2. One retry of the primary for temporary errors.
 * 3. First fallback model.
 * 4. Second fallback model.
 *
 * Authentication and invalid-request errors are not retried.
 */
async function callGeminiWithFailover(
  contents: any[],
  systemPrompt: string
): Promise<string> {
  const apiKey = GEMINI_API_KEY();

  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is missing from the server environment."
    );
  }

  let lastError: GeminiError | null = null;

  for (let index = 0; index < GEMINI_MODELS.length; index++) {
    const model = GEMINI_MODELS[index];

    const isPrimary = index === 0;
    const attempts = isPrimary ? 2 : 1;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        console.log(
          `[AI] Trying model: ${model} (attempt ${attempt}/${attempts})`
        );

        const answer = await callSingleGeminiModel(
          model,
          apiKey,
          contents,
          systemPrompt
        );

        console.log(`[AI] Success using model: ${model}`);

        return answer;
      } catch (err: any) {
        const error = err as GeminiError;
        lastError = error;

        console.error("[AI MODEL ERROR]", {
          model,
          attempt,
          status: error.status ?? null,
          message: error.message,
        });

        // Invalid key or invalid request:
        // Trying another model cannot fix these problems.
        if (
          error.status === 400 ||
          error.status === 401 ||
          error.status === 403
        ) {
          throw error;
        }

        if (!isRetryableError(error)) {
          break;
        }

        // Retry the primary model once after a short delay.
        if (isPrimary && attempt < attempts) {
          await sleep(PRIMARY_RETRY_DELAY_MS);
        }
      }
    }

    if (index < GEMINI_MODELS.length - 1) {
      console.warn(
        `[AI] Switching to fallback model after ${model} failed.`
      );
    }
  }

  throw (
    lastError ||
    new Error("All Gemini models failed.")
  );
}

function buildContents(
  userQuestion: string,
  history: AssistantHistoryMessage[],
  imageBase64?: string,
  imageMimeType?: string
): any[] {
  const contents: any[] = history.slice(-10).map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));

  const currentParts: any[] = [
    {
      text: userQuestion || "Please examine the attached image.",
    },
  ];

  if (imageBase64 && imageMimeType) {
    currentParts.push({
      inlineData: {
        mimeType: imageMimeType,
        data: imageBase64,
      },
    });
  }

  contents.push({
    role: "user",
    parts: currentParts,
  });

  return contents;
}

function ruleBasedFallback(
  ctx: AssistantContext,
  hasImage: boolean,
  language: "en" | "bn"
): string {
  if (hasImage) {
    return language === "bn"
      ? "দুঃখিত, এই মুহূর্তে AI সেবাটি সাময়িকভাবে ব্যস্ত বা অনুপলব্ধ। আপনার প্রেসক্রিপশনটি পড়া সম্ভব হয়নি। অনুগ্রহ করে কিছুক্ষণ পরে আবার চেষ্টা করুন। ওষুধের নাম বা ডোজ নিশ্চিত না হয়ে কোনো ওষুধ গ্রহণ করবেন না; প্রয়োজনে ডাক্তার বা ফার্মাসিস্টের সঙ্গে নিশ্চিত করুন।"
      : "Sorry, the AI service is temporarily busy or unavailable. Your prescription could not be processed. Please try again shortly. Do not take medicine based on an uncertain name or dose; confirm it with your doctor or pharmacist.";
  }

  if (ctx.appointmentIsFuture) {
    return futureAppointmentDepartureAnswer(ctx, language);
  }

  if (language === "bn") {
    return ctx.peopleAhead === 0
      ? `আপনি লাইনে পরবর্তী। আনুমানিক অপেক্ষার সময় ${toBengaliDigits(String(ctx.predictedMinutes))} মিনিট।`
      : `আপনার সামনে ${toBengaliDigits(String(ctx.peopleAhead))} জন রোগী আছে। আনুমানিক অপেক্ষার সময় ${toBengaliDigits(String(ctx.predictedMinutes))} মিনিট।`;
  }

  return ctx.peopleAhead === 0
    ? `You are next in the queue. Your estimated waiting time is ${ctx.predictedMinutes} minutes.`
    : `There are ${ctx.peopleAhead} patients ahead of you. Your estimated waiting time is ${ctx.predictedMinutes} minutes.`;
}

export async function askAssistant(
  userQuestion: string,
  ctx: AssistantContext,
  imageBase64?: string,
  imageMimeType?: string,
  language: "en" | "bn" = "en",
  history: AssistantHistoryMessage[] = []
): Promise<string> {
  const previousAssistantAskedForTravel =
    assistantAskedForTravelTime(history);

  const suppliedTravelMinutes = previousAssistantAskedForTravel
    ? parseTravelDuration(userQuestion)
    : null;

  const effectiveContext: AssistantContext = {
    ...ctx,
    driveMinutes:
      suppliedTravelMinutes !== null
        ? suppliedTravelMinutes
        : ctx.driveMinutes,
  };

  // Deterministic appointment calculation:
  // Gemini cannot override this result.
  if (
    !imageBase64 &&
    effectiveContext.appointmentIsFuture &&
    (isDepartureQuestion(userQuestion) ||
      suppliedTravelMinutes !== null)
  ) {
    console.log("[AI] Travel calculation handled locally.", {
      language,
      travelMinutes: suppliedTravelMinutes,
      appointmentMinutesUntil:
        effectiveContext.appointmentMinutesUntil,
    });

    return futureAppointmentDepartureAnswer(
      effectiveContext,
      language
    );
  }

  if (!GEMINI_API_KEY()) {
    console.error("[AI] GEMINI_API_KEY is missing.");

    return ruleBasedFallback(
      effectiveContext,
      !!imageBase64,
      language
    );
  }

  try {
    const systemPrompt = buildSystemPrompt(
      effectiveContext,
      language,
      !!imageBase64
    );

    const contents = buildContents(
      userQuestion,
      history,
      imageBase64,
      imageMimeType
    );

    return await callGeminiWithFailover(
      contents,
      systemPrompt
    );
  } catch (err: any) {
    console.error("[AI] All model attempts failed:", {
      status: err.status ?? null,
      message: err.message,
    });

    return ruleBasedFallback(
      effectiveContext,
      !!imageBase64,
      language
    );
  }
}
