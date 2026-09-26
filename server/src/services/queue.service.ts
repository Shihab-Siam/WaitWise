import { db } from "../prisma/db.ts";
import { broadcastQueueUpdate } from "../socket/index.ts";
import { logQueueEvent } from "./queue-event.service.ts";

function toDateKey(d: Temporal.Instant): string {
  return new Date((d as any).epochMilliseconds).toISOString().slice(0, 10);
}

export async function checkIn(patientId: number, appointmentId: number) {
  const appointment = await db.orm.public.Appointment
    .where({ id: appointmentId })
    .first();

  if (!appointment) {
    throw Object.assign(new Error("Appointment not found"), { status: 404 });
  }

  if (appointment.patientId !== patientId) {
    throw Object.assign(new Error("Not your appointment"), { status: 403 });
  }

  const existing = await db.orm.public.QueueEntry
    .where({ appointmentId })
    .first();

  if (existing) {
    return existing;
  }

  const doctorAppointments = await db.orm.public.Appointment
    .where({ doctorId: appointment.doctorId })
    .all();

  const apptDateKey = toDateKey(appointment.appointmentDate as any);

  const sameDayAppointments = doctorAppointments.filter((a) => {
    return toDateKey(a.appointmentDate as any) === apptDateKey;
  });

  const sameDayIds = sameDayAppointments.map((a) => a.id);

  const existingEntries = await db.orm.public.QueueEntry.all();
  const sameDayEntries = existingEntries.filter((e) =>
    sameDayIds.includes(e.appointmentId)
  );

  const queueNumber = sameDayEntries.length + 1;

  const entry = await db.orm.public.QueueEntry.create({
    appointmentId,
    queueNumber,
    status: "WAITING",
    checkedInAt: Temporal.Now.instant(),
  });

  await logQueueEvent(entry.id, "CHECKED_IN", { queueNumber });

  await db.orm.public.Appointment
    .where({ id: appointmentId })
    .update({ status: "CHECKED_IN" });

  const snapshot = await getQueueSnapshot(appointment.doctorId, apptDateKey);
  broadcastQueueUpdate(appointment.doctorId, apptDateKey, snapshot);

  return entry;
}

export async function getQueueSnapshot(doctorId: number, dateKey: string) {
  const doctorAppointments = await db.orm.public.Appointment
    .where({ doctorId })
    .all();

  const sameDayAppointments = doctorAppointments.filter(
    (a) => toDateKey(a.appointmentDate as any) === dateKey
  );

  const ids = sameDayAppointments.map((a) => a.id);

  const allEntries = await db.orm.public.QueueEntry.all();
  const entries = allEntries
    .filter((e) => ids.includes(e.appointmentId))
    .sort((a, b) => a.queueNumber - b.queueNumber);

  const currentServing = entries.find(
    (e) => e.status === "CALLED" || e.status === "IN_PROGRESS"
  );

  const waiting = entries.filter((e) => e.status === "WAITING");

  return {
    doctorId,
    date: dateKey,
    currentServing: currentServing
      ? {
          queueNumber: currentServing.queueNumber,
          status: currentServing.status,
        }
      : null,
    waitingCount: waiting.length,
    totalCount: entries.length,
    lastUpdated: Temporal.Now.instant().toString(),
  };
}

export async function advanceQueue(
  doctorId: number,
  dateKey: string,
  staffId: number
) {
  const doctorAppointments = await db.orm.public.Appointment
    .where({ doctorId })
    .all();

  const sameDayAppointments = doctorAppointments.filter(
    (a) => toDateKey(a.appointmentDate as any) === dateKey
  );

  const ids = sameDayAppointments.map((a) => a.id);

  const allEntries = await db.orm.public.QueueEntry.all();
  const entries = allEntries
    .filter((e) => ids.includes(e.appointmentId))
    .sort((a, b) => a.queueNumber - b.queueNumber);

  const current = entries.find(
    (e) => e.status === "CALLED" || e.status === "IN_PROGRESS"
  );

  if (current) {
    await db.orm.public.QueueEntry
      .where({ id: current.id })
      .update({
        status: "COMPLETED",
        completedAt: Temporal.Now.instant(),
      });

    await logQueueEvent(current.id, "COMPLETED");
  }

  const next = entries.find((e) => e.status === "WAITING");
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

  const snapshot = await getQueueSnapshot(doctorId, dateKey);
  broadcastQueueUpdate(doctorId, dateKey, snapshot);

  return snapshot;
}
