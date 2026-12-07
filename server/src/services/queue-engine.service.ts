import { db } from "../prisma/db.ts";
import { sqlPool } from "../prisma/sql.ts";
import { broadcastQueueUpdate } from "../socket/index.ts";
import * as notificationService from "./notification.service.ts";
import { dhakaDateKey } from "./appointment-token.service.ts";

export type QueueShift = "MORNING" | "NIGHT";
const BASE_SERVICE_MINUTES = 15;
const NEXT_MESSAGE = "You're next! The doctor is ready for you. Please proceed to the consultation room.";

function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

function getDateKey(value: any): string {
  return dhakaDateKey(new Date(value?.epochMilliseconds ?? value));
}

function minutesBetween(start: any, end: any): number {
  const startMs = start?.epochMilliseconds ?? new Date(start).getTime();
  const endMs = end?.epochMilliseconds ?? new Date(end).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  return Math.max(0, (endMs - startMs) / 60000);
}


async function withQueueLock<T>(doctorId: number, dateKey: string, shift: QueueShift, work: () => Promise<T>): Promise<T> {
  const client = await sqlPool.connect();
  const lockKey = `waitwise:appointment-token:${doctorId}:${dateKey}:${shift}`;
  let locked = false;
  try {
    await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [lockKey]);
    locked = true;
    return await work();
  } finally {
    if (locked) {
      try { await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockKey]); }
      catch (error) { console.error("[queue-engine] Failed to release queue lock:", error); }
    }
    client.release();
  }
}

async function getControl(doctorId: number, dateKey: string, shift: QueueShift) {
  const result = await sqlPool.query(
    `SELECT "paused", "pausedAt", "pauseAdjustmentMinutes", "reportedDelayMinutes", "updatedAt"
       FROM public.queuecontrol
      WHERE "doctorId" = $1 AND "dateKey" = $2::date AND "shift" = $3`,
    [doctorId, dateKey, shift],
  );
  return result.rows[0] ?? {
    paused: false,
    pausedAt: null,
    pauseAdjustmentMinutes: 0,
    reportedDelayMinutes: 0,
    updatedAt: new Date(),
  };
}

async function ensureQueueEntry(appointment: any) {
  let entry = await db.orm.public.QueueEntry.where({ appointmentId: appointment.id }).first();
  if (!entry) {
    entry = await db.orm.public.QueueEntry.create({
      appointmentId: appointment.id,
      queueNumber: appointment.tokenNumber,
      status: appointment.status === "IN_PROGRESS" ? "IN_PROGRESS" : "WAITING",
      checkedInAt: null,
      calledAt: null,
      startedAt: null,
      completedAt: null,
    } as any);
  }
  return entry;
}

async function loadGroup(doctorId: number, dateKey: string, shift: QueueShift) {
  const all = await db.orm.public.Appointment.where({ doctorId }).all();
  return all
    .filter((appointment) => getDateKey(appointment.appointmentDate) === dateKey)
    .filter((appointment) => ((appointment as any).shift ?? "MORNING") === shift)
    .filter((appointment) => appointment.status !== "CANCELLED")
    .sort((a, b) => a.tokenNumber - b.tokenNumber || a.id - b.id);
}

async function findNextWaiting(appointments: any[], excludedIds: number[] = []) {
  for (const appointment of appointments) {
    if (excludedIds.includes(appointment.id)) continue;
    if (!["BOOKED", "CHECKED_IN", "WAITING"].includes(appointment.status)) continue;
    const entry: any = await db.orm.public.QueueEntry.where({ appointmentId: appointment.id }).first();
    if (entry?.status === "CALLED") continue;
    return appointment;
  }
  return null;
}

async function findAlreadyCalled(appointments: any[], excludedIds: number[] = []) {
  for (const appointment of appointments) {
    if (excludedIds.includes(appointment.id)) continue;
    const entry: any = await db.orm.public.QueueEntry.where({ appointmentId: appointment.id }).first();
    if (entry?.status === "CALLED") return appointment;
  }
  return null;
}

async function averageServiceMinutes(doctorId: number): Promise<number> {
  const appointments = await db.orm.public.Appointment.where({ doctorId }).all();
  const ids = new Set(appointments.map((appointment) => appointment.id));
  const entries = (await db.orm.public.QueueEntry.all()).filter((entry) => ids.has(entry.appointmentId));
  const durations = entries
    .filter((entry: any) => entry.status === "COMPLETED" && entry.startedAt && entry.completedAt)
    .map((entry: any) => minutesBetween(entry.startedAt, entry.completedAt))
    .filter((duration) => duration >= 1 && duration <= 180)
    .slice(-50);
  if (durations.length < 3) return BASE_SERVICE_MINUTES;
  const average = durations.reduce((sum, duration) => sum + duration, 0) / durations.length;
  return Math.max(BASE_SERVICE_MINUTES, Math.round(average * 10) / 10);
}

async function buildQueue(doctorId: number, dateKey: string, shift: QueueShift) {
  const appointments = await loadGroup(doctorId, dateKey, shift);
  const users = await db.orm.public.User.all();
  const userMap = new Map(users.map((user) => [user.id, user]));
  const entries = await db.orm.public.QueueEntry.all();
  const entryMap = new Map(entries.map((entry: any) => [entry.appointmentId, entry]));
  const now = new Date();
  const nowInstant = Temporal.Now.instant();
  const current = appointments.find((appointment) => appointment.status === "IN_PROGRESS") ?? null;
  const calledAppointment = appointments.find((appointment) => (entryMap.get(appointment.id) as any)?.status === "CALLED") ?? null;
  const hasCalled = Boolean(calledAppointment);
  const waiting = appointments.filter((appointment) => ["BOOKED", "CHECKED_IN", "WAITING"].includes(appointment.status) && (entryMap.get(appointment.id) as any)?.status !== "CALLED");
  const [control, avgMinutes] = await Promise.all([
    getControl(doctorId, dateKey, shift),
    averageServiceMinutes(doctorId),
  ]);

  let currentRemaining = 0;
  let consultationOverrun = false;
  if (current) {
    const entry: any = entryMap.get(current.id);
    const startedAt = entry?.startedAt ?? entry?.calledAt ?? nowInstant;
    const effectiveNow = control.paused && control.pausedAt ? new Date(control.pausedAt) : now;
    const elapsedMinutes = minutesBetween(startedAt, effectiveNow);
    consultationOverrun = elapsedMinutes >= avgMinutes;

    // A consultation that runs beyond its estimate is still being served.
    // Never turn its next patient into a false 0-minute/NOW state. Keep a
    // one-minute floor and label the waiting queue Delayed until staff records
    // completion; the exact completion action will then make the next patient NOW.
    currentRemaining = Math.max(1, Math.ceil(avgMinutes - elapsedMinutes));
  }

  const adjustment = Number(control.pauseAdjustmentMinutes ?? 0) + Number(control.reportedDelayMinutes ?? 0);
  const hasCurrent = Boolean(current);
  const tokens = appointments.map((appointment) => {
    const index = waiting.findIndex((item) => item.id === appointment.id);
    const isWaiting = index >= 0;
    const entry: any = entryMap.get(appointment.id);
    let liveStatus: string = appointment.status;
    let estimatedWaitMinutes: number | null = null;
    let statusLabel: string = appointment.status;

    if (appointment.status === "IN_PROGRESS") {
      if (control.paused) {
        liveStatus = "PAUSED";
        statusLabel = "Paused";
        estimatedWaitMinutes = Math.max(0, currentRemaining + adjustment);
      } else {
        liveStatus = "SERVING";
        statusLabel = "Being served";
        estimatedWaitMinutes = 0;
      }
    } else if ((entry as any)?.status === "CALLED") {
      estimatedWaitMinutes = control.paused ? adjustment : 0;
      liveStatus = control.paused ? "PAUSED" : "NOW";
      statusLabel = control.paused ? "Paused" : "NOW";
    } else if (isWaiting) {
      const rawWait = (hasCurrent ? currentRemaining : 0) + (hasCalled ? avgMinutes : 0) + index * avgMinutes + adjustment;
      estimatedWaitMinutes = Math.max(0, Math.ceil(rawWait));
      if (control.paused) {
        liveStatus = "PAUSED";
        statusLabel = "Paused";
      } else if (consultationOverrun || Number(control.reportedDelayMinutes ?? 0) > 0) {
        liveStatus = "DELAYED";
        statusLabel = "Delayed";
      } else {
        liveStatus = "WAITING";
        statusLabel = `${estimatedWaitMinutes} min`;
      }
    } else if (appointment.status === "COMPLETED") {
      liveStatus = "COMPLETED";
      statusLabel = "Completed";
      estimatedWaitMinutes = 0;
    } else if (appointment.status === "NO_SHOW") {
      liveStatus = "NO_SHOW";
      statusLabel = "No-show";
      estimatedWaitMinutes = 0;
    }

    const patient = userMap.get(appointment.patientId);
    return {
      appointmentId: appointment.id,
      tokenNumber: appointment.tokenNumber,
      shift,
      patientName: patient?.name ?? "Unknown",
      patientPhone: patient?.phone ?? null,
      status: appointment.status,
      liveStatus,
      statusLabel,
      estimatedWaitMinutes,
      delaySeconds: estimatedWaitMinutes === null ? 0 : estimatedWaitMinutes * 60,
      position: isWaiting ? index + (hasCalled ? 2 : 1) : (entry as any)?.status === "CALLED" ? 1 : appointment.status === "IN_PROGRESS" ? 0 : null,
      startedAt: entry?.startedAt ?? null,
      completedAt: entry?.completedAt ?? null,
    };
  });

  return {
    doctorId,
    date: dateKey,
    shift,
    tokens,
    currentServing: current ? tokens.find((token) => token.appointmentId === current.id) : null,
    waitingCount: waiting.length,
    stats: {
      total: tokens.length,
      completed: tokens.filter((token) => token.liveStatus === "COMPLETED").length,
      serving: current?.tokenNumber ?? null,
      waiting: waiting.length,
    },
    control: {
      paused: Boolean(control.paused),
      pauseAdjustmentMinutes: Number(control.pauseAdjustmentMinutes ?? 0),
      reportedDelayMinutes: Number(control.reportedDelayMinutes ?? 0),
      consultationOverrun,
    },
    averageServiceMinutes: avgMinutes,
    lastUpdated: now.toISOString(),
  };
}

async function syncQueueEntry(appointment: any, status: "CALLED" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED", timestamp = Temporal.Now.instant()) {
  const entry: any = await ensureQueueEntry(appointment);
  const update: any = { status };
  if (status === "CALLED") {
    update.calledAt = timestamp;
  } else if (status === "IN_PROGRESS") {
    update.calledAt = entry.calledAt ?? timestamp;
    update.startedAt = timestamp;
  } else if (status === "COMPLETED") {
    update.completedAt = timestamp;
  }
  await db.orm.public.QueueEntry.where({ id: entry.id }).update(update);
  const eventType = status === "CALLED" ? "CALLED" : status === "IN_PROGRESS" ? "STARTED" : status === "COMPLETED" ? "COMPLETED" : "SKIPPED";
  await db.orm.public.QueueEvent.create({
    queueEntryId: entry.id,
    eventType,
    timestamp,
    metadata: JSON.stringify({ source: "STAFF_QUEUE_ENGINE" }),
  } as any);
}

async function notifyQueueShift(doctorId: number, dateKey: string, shift: QueueShift, title: string, body: string) {
  const appointments = await loadGroup(doctorId, dateKey, shift);
  for (const appointment of appointments) {
    if (["BOOKED", "CHECKED_IN", "WAITING", "IN_PROGRESS"].includes(appointment.status)) {
      await notificationService.notifyUser({ userId: appointment.patientId, appointmentId: appointment.id, title, body, type: "QUEUE_UPDATED" });
    }
  }
}

async function emitQueue(doctorId: number, dateKey: string, shift: QueueShift) {
  const snapshot = await buildQueue(doctorId, dateKey, shift);
  broadcastQueueUpdate(doctorId, dateKey, snapshot);
  return snapshot;
}

export async function getQueue(doctorId: number, dateKey: string, shift: QueueShift) {
  return buildQueue(doctorId, dateKey, shift);
}

async function callNextUnlocked(doctorId: number, dateKey: string, shift: QueueShift) {
  const controlBefore = await getControl(doctorId, dateKey, shift);
  if (controlBefore.paused) fail("The queue is paused. Resume it before calling the next patient.", 409);
  const appointments = await loadGroup(doctorId, dateKey, shift);
  const current = appointments.find((appointment) => appointment.status === "IN_PROGRESS");
  let alreadyCalled = false;
  if (!current) {
    for (const appointment of appointments) {
      const entry: any = await db.orm.public.QueueEntry.where({ appointmentId: appointment.id }).first();
      if (entry?.status === "CALLED") { alreadyCalled = true; break; }
    }
  }
  if (!current && alreadyCalled) return emitQueue(doctorId, dateKey, shift);
  const timestamp = Temporal.Now.instant();
  if (current) {
    await db.orm.public.Appointment.where({ id: current.id }).update({ status: "COMPLETED" });
    await syncQueueEntry(current, "COMPLETED", timestamp);
  }
  const control = await getControl(doctorId, dateKey, shift);
  const excludedIds = current ? [current.id] : [];
  const existingCalled = await findAlreadyCalled(appointments, excludedIds);
  if (existingCalled) return emitQueue(doctorId, dateKey, shift);
  const next = control.paused ? null : await findNextWaiting(appointments, excludedIds);
  if (next) {
    await db.orm.public.Appointment.where({ id: next.id }).update({ status: "WAITING" });
    await syncQueueEntry(next, "CALLED", timestamp);
    await notificationService.notifyUser({
      userId: next.patientId,
      appointmentId: next.id,
      title: "You're next!",
      body: NEXT_MESSAGE,
      type: "YOUR_TURN",
    });
  }
  return emitQueue(doctorId, dateKey, shift);
}

async function completeAndAdvanceUnlocked(doctorId: number, dateKey: string, shift: QueueShift, appointmentId?: number) {
  const appointments = await loadGroup(doctorId, dateKey, shift);
  const current = appointmentId
    ? appointments.find((appointment) => appointment.id === appointmentId)
    : appointments.find((appointment) => appointment.status === "IN_PROGRESS");
  if (!current) fail("No active consultation was found.", 404);
  if (current.status !== "IN_PROGRESS") fail("Only the patient currently being served can be completed.", 409);
  const timestamp = Temporal.Now.instant();
  await db.orm.public.Appointment.where({ id: current.id }).update({ status: "COMPLETED" });
  await syncQueueEntry(current, "COMPLETED", timestamp);

  const control = await getControl(doctorId, dateKey, shift);
  const existingCalled = await findAlreadyCalled(appointments, [current.id]);
  if (existingCalled) return emitQueue(doctorId, dateKey, shift);
  const next = control.paused ? null : await findNextWaiting(appointments, [current.id]);
  if (next) {
    await db.orm.public.Appointment.where({ id: next.id }).update({ status: "WAITING" });
    await syncQueueEntry(next, "CALLED", timestamp);
    await notificationService.notifyUser({
      userId: next.patientId,
      appointmentId: next.id,
      title: "You're next!",
      body: NEXT_MESSAGE,
      type: "YOUR_TURN",
    });
  }
  return emitQueue(doctorId, dateKey, shift);
}

async function startConsultationUnlocked(doctorId: number, dateKey: string, shift: QueueShift, appointmentId?: number) {
  const control = await getControl(doctorId, dateKey, shift);
  if (control.paused) fail("The queue is paused. Resume it before starting a consultation.", 409);
  const appointments = await loadGroup(doctorId, dateKey, shift);
  let target = appointmentId
    ? appointments.find((appointment) => appointment.id === appointmentId)
    : null;
  if (!appointmentId) {
    for (const appointment of appointments) {
      if (appointment.status !== "WAITING") continue;
      const candidate: any = await db.orm.public.QueueEntry.where({ appointmentId: appointment.id }).first();
      if (candidate?.status === "CALLED") { target = appointment; break; }
    }
  }
  if (!target) fail("No patient is ready to start consultation.", 404);
  if (["COMPLETED", "CANCELLED", "NO_SHOW"].includes(target.status)) fail("This appointment is no longer active.");
  const entry: any = await db.orm.public.QueueEntry.where({ appointmentId: target.id }).first();
  if (!entry || entry.status !== "CALLED") fail("Call the patient before starting the consultation.", 409);
  const anotherServing = appointments.find((appointment) => appointment.status === "IN_PROGRESS");
  if (anotherServing) fail("Another consultation is already in progress.", 409);
  const timestamp = Temporal.Now.instant();
  await db.orm.public.Appointment.where({ id: target.id }).update({ status: "IN_PROGRESS" });
  await syncQueueEntry(target, "IN_PROGRESS", timestamp);
  return emitQueue(doctorId, dateKey, shift);
}

async function skipAppointmentUnlocked(doctorId: number, dateKey: string, shift: QueueShift, appointmentId: number) {
  const appointments = await loadGroup(doctorId, dateKey, shift);
  const target = appointments.find((appointment) => appointment.id === appointmentId);
  if (!target) fail("Appointment not found in the selected queue.", 404);
  if (["COMPLETED", "CANCELLED", "NO_SHOW"].includes(target.status)) fail("This appointment is already closed.");
  const existingEntry: any = await db.orm.public.QueueEntry.where({ appointmentId: target.id }).first();
  const wasServing = target.status === "IN_PROGRESS";
  const wasCalled = existingEntry?.status === "CALLED";
  await db.orm.public.Appointment.where({ id: target.id }).update({ status: "NO_SHOW" });
  const entry: any = await ensureQueueEntry(target);
  await db.orm.public.QueueEntry.where({ id: entry.id }).update({ status: "SKIPPED" });
  await db.orm.public.QueueEvent.create({
    queueEntryId: entry.id,
    eventType: "SKIPPED",
    timestamp: Temporal.Now.instant(),
    metadata: JSON.stringify({ source: "STAFF_QUEUE_ENGINE" }),
  } as any);
  if (wasServing || wasCalled) {
    const control = await getControl(doctorId, dateKey, shift);
    const existingCalled = await findAlreadyCalled(appointments, [target.id]);
    const next = (control.paused || existingCalled) ? null : await findNextWaiting(appointments, [target.id]);
    if (next) {
      const timestamp = Temporal.Now.instant();
      await db.orm.public.Appointment.where({ id: next.id }).update({ status: "WAITING" });
      await syncQueueEntry(next, "CALLED", timestamp);
      await notificationService.notifyUser({ userId: next.patientId, appointmentId: next.id, title: "You're next!", body: NEXT_MESSAGE, type: "YOUR_TURN" });
    }
  }
  return emitQueue(doctorId, dateKey, shift);
}

async function callSpecificUnlocked(doctorId: number, dateKey: string, shift: QueueShift, tokenNumber: number) {
  const appointments = await loadGroup(doctorId, dateKey, shift);
  const target = appointments.find((appointment) => appointment.tokenNumber === tokenNumber);
  if (!target) fail("Token not found in the selected queue.", 404);
  if (["COMPLETED", "NO_SHOW"].includes(target.status)) fail("This token is no longer active.");
  const control = await getControl(doctorId, dateKey, shift);
  if (control.paused) fail("The queue is paused. Resume it before calling a patient.", 409);
  const timestamp = Temporal.Now.instant();
  const current = appointments.find((appointment) => appointment.status === "IN_PROGRESS");
  if (current && current.id !== target.id) {
    await db.orm.public.Appointment.where({ id: current.id }).update({ status: "COMPLETED" });
    await syncQueueEntry(current, "COMPLETED", timestamp);
  }
  for (const appointment of appointments) {
    if (appointment.id === target.id) continue;
    const entry: any = await db.orm.public.QueueEntry.where({ appointmentId: appointment.id }).first();
    if (entry?.status === "CALLED") {
      await db.orm.public.QueueEntry.where({ id: entry.id }).update({ status: "WAITING" });
    }
  }
  const targetEntry: any = await db.orm.public.QueueEntry.where({ appointmentId: target.id }).first();
  if (target.status !== "IN_PROGRESS" && targetEntry?.status !== "CALLED") {
    await db.orm.public.Appointment.where({ id: target.id }).update({ status: "WAITING" });
    await syncQueueEntry(target, "CALLED", timestamp);
    await notificationService.notifyUser({ userId: target.patientId, appointmentId: target.id, title: "You're next!", body: NEXT_MESSAGE, type: "YOUR_TURN" });
  }
  return emitQueue(doctorId, dateKey, shift);
}

async function setPausedUnlocked(doctorId: number, dateKey: string, shift: QueueShift, paused: boolean) {
  if (paused) {
    await sqlPool.query(
      `INSERT INTO public.queuecontrol AS qc ("doctorId", "dateKey", "shift", "paused", "pausedAt", "pauseAdjustmentMinutes", "reportedDelayMinutes", "updatedAt")
       VALUES ($1, $2::date, $3, TRUE, NOW(), 5, 0, NOW())
       ON CONFLICT ("doctorId", "dateKey", "shift") DO UPDATE
         SET "paused" = TRUE,
             "pausedAt" = CASE WHEN qc."paused" THEN qc."pausedAt" ELSE NOW() END,
             "pauseAdjustmentMinutes" = CASE WHEN qc."paused" THEN qc."pauseAdjustmentMinutes" ELSE qc."pauseAdjustmentMinutes" + 5 END,
             "updatedAt" = NOW()`,
      [doctorId, dateKey, shift],
    );
  } else {
    const priorControl = await getControl(doctorId, dateKey, shift);
    if (priorControl.paused && priorControl.pausedAt) {
      const pausedDurationMs = Math.max(0, Date.now() - new Date(priorControl.pausedAt).getTime());
      if (pausedDurationMs > 0) {
        await sqlPool.query(
          `UPDATE public."queueEntry" AS qe
              SET "startedAt" = CASE
                    WHEN qe."startedAt" IS NOT NULL THEN qe."startedAt" + ($2::double precision * INTERVAL '1 millisecond')
                    ELSE qe."startedAt"
                  END,
                  "calledAt" = CASE
                    WHEN qe."startedAt" IS NULL AND qe."calledAt" IS NOT NULL THEN qe."calledAt" + ($2::double precision * INTERVAL '1 millisecond')
                    ELSE qe."calledAt"
                  END,
                  "updatedAt" = NOW()
             FROM public.appointment AS a
            WHERE qe."appointmentId" = a."id"
              AND a."doctorId" = $1
              AND (a."appointmentDate" AT TIME ZONE 'Asia/Dhaka')::date = $3::date
              AND a."shift" = $4
              AND a."status" = 'IN_PROGRESS'
              AND qe."status" = 'IN_PROGRESS'
              AND qe."startedAt" IS NOT NULL`,
          [doctorId, pausedDurationMs, dateKey, shift],
        );
      }
    }
    await sqlPool.query(
      `INSERT INTO public.queuecontrol AS qc ("doctorId", "dateKey", "shift", "paused", "pausedAt", "pauseAdjustmentMinutes", "reportedDelayMinutes", "updatedAt")
       VALUES ($1, $2::date, $3, FALSE, NULL, 0, 0, NOW())
       ON CONFLICT ("doctorId", "dateKey", "shift") DO UPDATE SET "paused" = FALSE, "pausedAt" = NULL, "updatedAt" = NOW()`,
      [doctorId, dateKey, shift],
    );
  }
  if (!paused) {
    const appointments = await loadGroup(doctorId, dateKey, shift);
    const current = appointments.find((appointment) => appointment.status === "IN_PROGRESS");
    let calledAlready = false;
    for (const appointment of appointments) {
      const entry: any = await db.orm.public.QueueEntry.where({ appointmentId: appointment.id }).first();
      if (entry?.status === "CALLED") { calledAlready = true; break; }
    }
    if (!current && !calledAlready) {
      const next = await findNextWaiting(appointments);
      if (next) {
        const timestamp = Temporal.Now.instant();
        await db.orm.public.Appointment.where({ id: next.id }).update({ status: "WAITING" });
        await syncQueueEntry(next, "CALLED", timestamp);
        await notificationService.notifyUser({ userId: next.patientId, appointmentId: next.id, title: "You're next!", body: NEXT_MESSAGE, type: "YOUR_TURN" });
      }
    }
  }
  await notifyQueueShift(
    doctorId,
    dateKey,
    shift,
    paused ? "Queue paused" : "Queue resumed",
    paused
      ? "The queue is temporarily paused. Your estimated wait includes a five-minute adjustment."
      : "The queue has resumed. Your waiting estimate will continue updating.",
  );
  return emitQueue(doctorId, dateKey, shift);
}

async function reportDelayUnlocked(doctorId: number, dateKey: string, shift: QueueShift, reportedById: number, delayMinutes: 15 | 30 | 60, reason?: string) {
  await sqlPool.query(
    `INSERT INTO public.queuecontrol AS qc ("doctorId", "dateKey", "shift", "paused", "pausedAt", "pauseAdjustmentMinutes", "reportedDelayMinutes", "updatedAt")
     VALUES ($1, $2::date, $3, FALSE, NULL, 0, $4, NOW())
     ON CONFLICT ("doctorId", "dateKey", "shift") DO UPDATE
       SET "reportedDelayMinutes" = qc."reportedDelayMinutes" + EXCLUDED."reportedDelayMinutes",
           "updatedAt" = NOW()`,
    [doctorId, dateKey, shift, delayMinutes],
  );
  const appointments = await loadGroup(doctorId, dateKey, shift);
  const reportTarget = appointments.find((appointment) => ["BOOKED", "CHECKED_IN", "WAITING", "IN_PROGRESS"].includes(appointment.status));
  if (reportTarget) {
    await db.orm.public.DelayReport.create({
      appointmentId: reportTarget.id,
      reportedById,
      delayMinutes,
      reason: reason ?? null,
      status: "VERIFIED",
    } as any);
  }
  await notifyQueueShift(
    doctorId,
    dateKey,
    shift,
    "Doctor running late",
    `The queue has been delayed by ${delayMinutes} minutes. Your estimated wait has been updated.`,
  );
  return emitQueue(doctorId, dateKey, shift);
}

export async function callNext(doctorId: number, dateKey: string, shift: QueueShift) {
  return withQueueLock(doctorId, dateKey, shift, () => callNextUnlocked(doctorId, dateKey, shift));
}

export async function completeAndAdvance(doctorId: number, dateKey: string, shift: QueueShift, appointmentId?: number) {
  return withQueueLock(doctorId, dateKey, shift, () => completeAndAdvanceUnlocked(doctorId, dateKey, shift, appointmentId));
}

export async function startConsultation(doctorId: number, dateKey: string, shift: QueueShift, appointmentId?: number) {
  return withQueueLock(doctorId, dateKey, shift, () => startConsultationUnlocked(doctorId, dateKey, shift, appointmentId));
}

export async function skipAppointment(doctorId: number, dateKey: string, shift: QueueShift, appointmentId: number) {
  return withQueueLock(doctorId, dateKey, shift, () => skipAppointmentUnlocked(doctorId, dateKey, shift, appointmentId));
}

export async function callSpecific(doctorId: number, dateKey: string, shift: QueueShift, tokenNumber: number) {
  return withQueueLock(doctorId, dateKey, shift, () => callSpecificUnlocked(doctorId, dateKey, shift, tokenNumber));
}

export async function setPaused(doctorId: number, dateKey: string, shift: QueueShift, paused: boolean) {
  return withQueueLock(doctorId, dateKey, shift, () => setPausedUnlocked(doctorId, dateKey, shift, paused));
}

export async function reportDelay(doctorId: number, dateKey: string, shift: QueueShift, reportedById: number, delayMinutes: 15 | 30 | 60, reason?: string) {
  return withQueueLock(doctorId, dateKey, shift, () => reportDelayUnlocked(doctorId, dateKey, shift, reportedById, delayMinutes, reason));
}

export async function getPauseStatus(doctorId: number, dateKey: string, shift: QueueShift) {
  const control = await getControl(doctorId, dateKey, shift);
  return {
    doctorId,
    date: dateKey,
    shift,
    paused: Boolean(control.paused),
    pauseAdjustmentMinutes: Number(control.pauseAdjustmentMinutes ?? 0),
    reportedDelayMinutes: Number(control.reportedDelayMinutes ?? 0),
  };
}
