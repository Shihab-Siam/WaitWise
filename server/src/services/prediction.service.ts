import { db } from "../prisma/db.ts";
import { dhakaDateKey } from "./appointment-token.service.ts";
import { getQueue } from "./queue-engine.service.ts";

function dateFromAppointment(value: any): string {
  return dhakaDateKey(new Date(value?.epochMilliseconds ?? value));
}

function predictionPayload(doctorId: number, date: string, shift: "MORNING" | "NIGHT", queue: any, appointmentId?: number) {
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
  const predictedMinutes = Math.max(0, token.estimatedWaitMinutes);
  return {
    doctorId, date, shift, hasWaiting: true,
    currentServing: queue.currentServing?.tokenNumber ?? null,
    waitingCount: waiting.length,
    prediction: {
      peopleAhead: Math.max(0, (token.position ?? 1) - 1),
      avgServiceMinutes: queue.averageServiceMinutes,
      currentDelayMinutes: queue.control.pauseAdjustmentMinutes + queue.control.reportedDelayMinutes,
      walkInExtraMinutes: 0,
      predictedMinutes,
      predictedRangeMinutes: [predictedMinutes, predictedMinutes],
      confidence: 0.5,
      basedOnSamples: 0,
    },
    reason: "ok",
    lastUpdated: queue.lastUpdated,
  };
}

export async function predictForDoctor(doctorId: number, dateKey: string, shift: "MORNING" | "NIGHT" = "MORNING") {
  const queue = await getQueue(doctorId, dateKey, shift);
  return predictionPayload(doctorId, dateKey, shift, queue);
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
    ...predictionPayload(appointment.doctorId, date, shift, queue, appointmentId),
  };
}
