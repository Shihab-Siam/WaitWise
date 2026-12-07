import { api } from "./client";

export type PredictionResult = {
  doctorId: number;
  date: string;
  hasWaiting: boolean;
  currentServing: number | null;
  waitingCount: number;
  prediction: {
    peopleAhead: number;
    avgServiceMinutes: number;
    currentDelayMinutes: number;
    predictedMinutes: number;
    predictedRangeMinutes: [number, number];
    basedOnSamples: number;
    source?: "TENSORFLOW_LITE_SIMULATED" | "QUEUE_ENGINE_FALLBACK";
    confidence: number | null;
    reliabilityNotice?: string;
    evaluation?: { model_mae_minutes?: number; baseline_mae_minutes?: number; mae_improvement_percent?: number; real_world_validated?: boolean } | null;
  } | null;
  lastUpdated: string;
};

export async function getPrediction(doctorId: number, date: string) {
  const { data } = await api.get<PredictionResult>(
    `/api/predictions?doctorId=${doctorId}&date=${date}`
  );
  return data;
}

export async function getPredictionForAppointment(appointmentId: number) {
  const { data } = await api.get<PredictionResult & { appointmentId: number }>(
    `/api/predictions/appointment/${appointmentId}`
  );
  return data;
}
