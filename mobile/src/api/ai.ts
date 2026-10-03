import { api } from "./client";

export type AssistantRequest = {
  appointmentId: number;
  question: string;
  distanceKm?: number;
  driveMinutes?: number;
  walkMinutes?: number;
};

export async function askAssistant(req: AssistantRequest): Promise<string> {
  const { data } = await api.post("/api/ai/ask", req);
  return data.answer as string;
}
