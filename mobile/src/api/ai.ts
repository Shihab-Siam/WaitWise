import { api } from "./client";

export type AiConversationMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function askAssistant(params: {
  appointmentId: number;
  question: string;
  distanceKm?: number;
  driveMinutes?: number;
  walkMinutes?: number;
  imageBase64?: string | null;
  imageMimeType?: string | null;
  language?: "en" | "bn";
  history?: AiConversationMessage[];
}) {
  const { data } = await api.post("/api/ai/ask", params);
  return data.answer as string;
}
