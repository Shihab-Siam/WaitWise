import { db } from "../prisma/db.ts";
import { broadcastQueueUpdate } from "../socket/index.ts";
import { logQueueEvent } from "./queue-event.service.ts";

function toDateKey(d: Temporal.Instant): string {
  return new Date((d as any).epochMilliseconds).toISOString().slice(0, 10);
}

export async function getStaffQueue(doctorId: number, dateKey: string) {
  const appointments = await db.orm.public.Appointment
    .where({ doctorId })
    .all();

  const sameDay = appointments.filter(
    (a) => toDateKey(a.appointmentDate as any) === dateKey
  );
  const apptIds = new Set(sameDay.map((a) => a.id));
  const apptMap = new Map(sameDay.map((a) => [a.id, a]));

  const allEntries = await db.orm.public.QueueEntry.all();
  const entries = allEntries
    .filter((e) => apptIds.has(e.appointmentId))
    .sort((a, b) => a.queueNumber - b.queueNumber);

  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((u) => [u.id, u]));

  const data = entries.map((e) => {
    const appt = apptMap.get(e.appointmentId);
    const patient = appt ? userMap.get(appt.patientId) : null;
    return {
      id: e.id,
      queueNumber: e.queueNumber,
      status: e.status,
      patientName: patient?.name ?? "Unknown",
      patientId: patient?.id ?? null,
      appointmentId: e.appointmentId,
      checkedInAt: e.checkedInAt,
      calledAt: e.calledAt,
      startedAt: e.startedAt,
      completedAt: e.completedAt,
    };
  });

  const currentServing =
    data.find((e) => e.status === "CALLED" || e.status === "IN_PROGRESS") ?? null;
  const waiting = data.filter((e) => e.status === "WAITING");
  const completed = data.filter((e) => e.status === "COMPLETED");
  const skipped = data.filter((e) => e.status === "SKIPPED");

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

export async function completeOnly(doctorId: number, dateKey: string) {
  const snapshot = await getStaffQueue(doctorId, dateKey);
  const current = snapshot.currentServing;
  if (!current) {
    throw Object.assign(new Error("No one is currently being served"), { status: 400 });
  }

  await db.orm.public.QueueEntry
    .where({ id: current.id })
    .update({
      status: "COMPLETED",
      completedAt: Temporal.Now.instant(),
    });

  await logQueueEvent(current.id, "COMPLETED");

  await db.orm.public.Appointment
    .where({ id: current.appointmentId })
    .update({ status: "COMPLETED" });

  const updated = await getStaffQueue(doctorId, dateKey);
  broadcastQueueUpdate(doctorId, dateKey, updated);
  return updated;
}

export async function skipCurrent(doctorId: number, dateKey: string) {
  const snapshot = await getStaffQueue(doctorId, dateKey);
  const current = snapshot.currentServing;
  if (!current) {
    throw Object.assign(new Error("No one is currently being served"), { status: 400 });
  }

  await db.orm.public.QueueEntry
    .where({ id: current.id })
    .update({ status: "SKIPPED" });

  await logQueueEvent(current.id, "SKIPPED");

  await db.orm.public.Appointment
    .where({ id: current.appointmentId })
    .update({ status: "NO_SHOW" });

  const next = snapshot.waiting[0];
  if (next) {
    await db.orm.public.QueueEntry
      .where({ id: next.id })
      .update({
        status: "CALLED",
        calledAt: Temporal.Now.instant(),
      });

    await logQueueEvent(next.id, "CALLED", { queueNumber: next.queueNumber });

    await db.orm.public.Appointment
      .where({ id: next.appointmentId })
      .update({ status: "IN_PROGRESS" });
  }

  const updated = await getStaffQueue(doctorId, dateKey);
  broadcastQueueUpdate(doctorId, dateKey, updated);
  return updated;
}

export async function startService(doctorId: number, dateKey: string) {
  const snapshot = await getStaffQueue(doctorId, dateKey);
  const current = snapshot.currentServing;
  if (!current) {
    throw Object.assign(new Error("No one is currently being called"), { status: 400 });
  }

  await db.orm.public.QueueEntry
    .where({ id: current.id })
    .update({
      status: "IN_PROGRESS",
      startedAt: Temporal.Now.instant(),
    });

  await logQueueEvent(current.id, "STARTED");

  const updated = await getStaffQueue(doctorId, dateKey);
  broadcastQueueUpdate(doctorId, dateKey, updated);
  return updated;
}
