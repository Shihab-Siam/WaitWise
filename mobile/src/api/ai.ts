import { api } from "./client";

export async function askAssistant(params: {
  appointmentId: number;
  question: string;
  distanceKm?: number;
  driveMinutes?: number;
  walkMinutes?: number;
  imageBase64?: string | null;
  imageMimeType?: string | null;
}) {
  const { data } = await api.post("/api/ai/ask", params);
  return data.answer;
}
