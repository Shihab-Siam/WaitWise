import { db } from "../prisma/db.ts";
import { broadcastQueueUpdate } from "../socket/index.ts";
import { dhakaDateKey } from "./appointment-token.service.ts";

/** Compare by LOCAL calendar day — matches how seed:demo writes appointments */
function localDateKey(ms: number): string {
  return dhakaDateKey(new Date(ms));
}

async function loadTodaysAppointments(doctorId: number, dateKey: string) {
  const all = await db.orm.public.Appointment.where({ doctorId }).all();
  return all.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    return localDateKey(ms) === dateKey;
  });
}

export async function getStaffQueue(doctorId: number, dateKey: string) {
  const todays = await loadTodaysAppointments(doctorId, dateKey);
  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((u) => [u.id, u]));

  const sorted = [...todays].sort((a, b) => {
    const shiftOrder = ((a as any).shift ?? "MORNING") === ((b as any).shift ?? "MORNING") ? 0 : ((a as any).shift ?? "MORNING") === "MORNING" ? -1 : 1;
    return shiftOrder || a.tokenNumber - b.tokenNumber;
  });

  const toRow = (a: any) => {
    const patient = userMap.get(a.patientId);
    const apptMs = (a.appointmentDate as any).epochMilliseconds;
    return {
      id: a.id,
      appointmentId: a.id,
      tokenNumber: a.tokenNumber,
      shift: (a as any).shift ?? "MORNING",
      queueNumber: a.tokenNumber,
      status: a.status,
      patientName: patient?.name ?? "Unknown",
      patientId: a.patientId,
      appointmentTime: new Date(apptMs).toISOString(),
      checkedInAt: null,
      calledAt: null,
      startedAt: null,
      completedAt: null,
    };
  };

  const data = sorted.map(toRow);

  const currentServing =
    data.find((e) => e.status === "IN_PROGRESS") ?? null;
  const waiting = data.filter((e) =>
    ["BOOKED", "CHECKED_IN", "WAITING"].includes(e.status)
  );
  const completed = data.filter((e) => e.status === "COMPLETED");
  const skipped = data.filter((e) => e.status === "NO_SHOW");

  return {
    doctorId,
    date: dateKey,
    currentServing,
    waiting,
    completed,
    skipped,
    stats: {
      total: data.length,
      completed: completed.length,
      waiting: waiting.length,
      skipped: skipped.length,
    },
  };
}

async function resolveTarget(
  doctorId: number,
  dateKey: string,
  appointmentId?: number
) {
  const todays = await loadTodaysAppointments(doctorId, dateKey);
  if (appointmentId) {
    const hit = todays.find((a) => a.id === appointmentId);
    if (hit) return hit;
    // Fallback: search all appointments in case of date edge cases
    const all = await db.orm.public.Appointment.where({ doctorId }).all();
    const fallback = all.find((a) => a.id === appointmentId);
    if (fallback) return fallback;
    throw Object.assign(new Error("Appointment not found"), { status: 404 });
  }
  const serving = todays.find((a) => a.status === "IN_PROGRESS");
  if (serving) return serving;
  throw Object.assign(new Error("No one is currently being served"), { status: 400 });
}

export async function completeOnly(
  doctorId: number,
  dateKey: string,
  appointmentId?: number
) {
  const target = await resolveTarget(doctorId, dateKey, appointmentId);

  await db.orm.public.Appointment
    .where({ id: target.id })
    .update({ status: "COMPLETED" });

  const updated = await getStaffQueue(doctorId, dateKey);
  broadcastQueueUpdate(doctorId, dateKey, updated);

  return {
    completed: target.id,
    tokenNumber: target.tokenNumber,
    queue: updated,
  };
}

export async function skipCurrent(
  doctorId: number,
  dateKey: string,
  appointmentId?: number
) {
  const target = await resolveTarget(doctorId, dateKey, appointmentId);

  await db.orm.public.Appointment
    .where({ id: target.id })
    .update({ status: "NO_SHOW" });

  const updated = await getStaffQueue(doctorId, dateKey);
  broadcastQueueUpdate(doctorId, dateKey, updated);

  return {
    skipped: target.id,
    tokenNumber: target.tokenNumber,
    queue: updated,
  };
}

export async function startService(
  doctorId: number,
  dateKey: string,
  appointmentId?: number
) {
  const target = await resolveTarget(doctorId, dateKey, appointmentId);

  await db.orm.public.Appointment
    .where({ id: target.id })
    .update({ status: "IN_PROGRESS" });

  const updated = await getStaffQueue(doctorId, dateKey);
  broadcastQueueUpdate(doctorId, dateKey, updated);
  return updated;
}
