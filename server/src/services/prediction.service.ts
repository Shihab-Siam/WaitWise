import { db } from "../prisma/db.ts";
import { dhakaDateKey } from "./appointment-token.service.ts";
import { getQueue } from "./queue-engine.service.ts";

function dateFromAppointment(value: any): string {
  return dhakaDateKey(new Date(value?.epochMilliseconds ?? value));
}

async function predictionPayload(doctorId: number, date: string, shift: "MORNING" | "NIGHT", queue: any, appointmentId?: number) {
  const token = appointmentId
    ? queue.tokens.find((item: any) => item.appointmentId === appointmentId)
    : queue.tokens.find((item: any) => item.liveStatus === "WAITING" || item.liveStatus === "DELAYED" || item.liveStatus === "PAUSED" || item.liveStatus === "NOW");
  const waiting = queue.tokens.filter((item: any) => ["WAITING", "DELAYED", "PAUSED", "NOW"].includes(item.liveStatus));
  if (!token || token.estimatedWaitMinutes == null) {
    return {
      doctorId, date, shift, hasWaiting: false,
      currentServing: queue.currentServing?.tokenNumber ?? null,
      waitingCount: waiting.length,
      prediction: null,
      reason: "no_waiting_patients",
      lastUpdated: queue.lastUpdated,
    };
  }
  const queueEstimate = Math.max(0, token.estimatedWaitMinutes);
  const features = {
    people_ahead: Math.max(0, (token.position ?? 1) - 1),
    avg_service_minutes: Number(queue.averageServiceMinutes ?? 15),
    current_delay_minutes: Number(queue.control.pauseAdjustmentMinutes ?? 0) + Number(queue.control.reportedDelayMinutes ?? 0),
    walk_in_extra_minutes: 0,
    is_night_shift: shift === "NIGHT" ? 1 : 0,
  };

  let predictedMinutes = queueEstimate;
  let predictionSource = "QUEUE_ENGINE_FALLBACK";
  let modelEvaluation: any = null;

  const mlServiceUrl = process.env.ML_SERVICE_URL?.replace(/\/$/, "");
  const mlServiceToken = process.env.ML_SERVICE_TOKEN;
  if (mlServiceUrl && mlServiceToken) {
    try {
      const response = await fetch(`${mlServiceUrl}/predict`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-ML-Token": mlServiceToken,
        },
        body: JSON.stringify(features),
        signal: AbortSignal.timeout(2500),
      });
      if (response.ok) {
        const result = await response.json() as any;
        if (Number.isFinite(result.predicted_minutes)) {
          predictedMinutes = Math.max(0, Math.round(result.predicted_minutes));
          predictionSource = "TENSORFLOW_LITE_SIMULATED";
          modelEvaluation = result.evaluation ?? null;
        }
      } else {
        console.warn(`[prediction] ML service returned ${response.status}; using queue estimate`);
      }
    } catch (error) {
      console.warn("[prediction] ML service unavailable; using queue estimate:", error);
    }
  }

  return {
    doctorId, date, shift, hasWaiting: true,
    currentServing: queue.currentServing?.tokenNumber ?? null,
    waitingCount: waiting.length,
    prediction: {
      ...features,
      peopleAhead: features.people_ahead,
      avgServiceMinutes: features.avg_service_minutes,
      currentDelayMinutes: features.current_delay_minutes,
      walkInExtraMinutes: features.walk_in_extra_minutes,
      predictedMinutes,
      predictedRangeMinutes: null,
      confidence: null,
      basedOnSamples: predictionSource === "TENSORFLOW_LITE_SIMULATED" ? 6000 : 0,
      source: predictionSource,
      evaluation: modelEvaluation,
      reliabilityNotice: predictionSource === "TENSORFLOW_LITE_SIMULATED"
        ? "Experimental model evaluated on simulated data; real-clinic accuracy is not established."
        : "Using the live queue-engine estimate because the ML model is unavailable.",
    },
    reason: "ok",
    lastUpdated: queue.lastUpdated,
  };
}

export async function predictForDoctor(doctorId: number, dateKey: string, shift: "MORNING" | "NIGHT" = "MORNING") {
  const queue = await getQueue(doctorId, dateKey, shift);
  return await predictionPayload(doctorId, dateKey, shift, queue);
}

export async function predictForAppointment(
  appointmentId: number,
  requester?: { userId: number; role: string },
) {
  const appointment = await db.orm.public.Appointment.where({ id: appointmentId }).first();
  if (!appointment) throw Object.assign(new Error("Appointment not found"), { status: 404 });
  if (
    requester?.role === "PATIENT" &&
    appointment.patientId !== requester.userId
  ) {
    throw Object.assign(new Error("Not your appointment"), { status: 403 });
  }
  const date = dateFromAppointment(appointment.appointmentDate);
  const shift = ((appointment as any).shift ?? "MORNING") as "MORNING" | "NIGHT";
  const queue = await getQueue(appointment.doctorId, date, shift);
  return {
    appointmentId,
    ...await predictionPayload(appointment.doctorId, date, shift, queue, appointmentId),
  };
}
