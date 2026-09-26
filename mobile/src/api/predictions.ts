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
    confidence: number;
    basedOnSamples: number;
  } | null;
  lastUpdated: string;
};

export async function getPrediction(doctorId: number, date: string) {
  const { data } = await api.get<PredictionResult>(
    `/api/predictions?doctorId=${doctorId}&date=${date}`
  );
  return data;
}
