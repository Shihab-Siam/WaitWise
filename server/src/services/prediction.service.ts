import { db } from "../prisma/db.ts";

function toDateKey(d: Temporal.Instant): string {
  return new Date((d as any).epochMilliseconds).toISOString().slice(0, 10);
}

function minutesBetween(a: Temporal.Instant, b: Temporal.Instant): number {
  const aMs = (a as any).epochMilliseconds;
  const bMs = (b as any).epochMilliseconds;
  return (bMs - aMs) / 1000 / 60;
}

/**
 * Average minutes between consecutive CALLED events for a doctor,
 * over the last N days of queue history.
 * Returns null if there's not enough data.
 */
async function historicalServiceMinutes(
  doctorId: number,
  lookbackDays = 30
): Promise<{ avg: number; sampleCount: number; stdDev: number } | null> {
  // Get all appointments for this doctor
  const appointments = await db.orm.public.Appointment
    .where({ doctorId })
    .all();

  const apptIds = new Set(appointments.map((a) => a.id));

  // Get all queue entries for these appointments
  const allEntries = await db.orm.public.QueueEntry.all();
  const entries = allEntries.filter((e) => apptIds.has(e.appointmentId));
  const entryIds = new Set(entries.map((e) => e.id));

  // Get all CALLED events for these entries
  const cutoffMs =
    (Temporal.Now.instant().subtract({ hours: lookbackDays * 24 }) as any)
      .epochMilliseconds;

  const allEvents = await db.orm.public.QueueEvent.all();
  const calledEvents = allEvents
    .filter(
      (e) =>
        entryIds.has(e.queueEntryId) &&
        e.eventType === "CALLED" &&
        (e.timestamp as any).epochMilliseconds >= cutoffMs
    )
    .sort(
      (a, b) =>
        (a.timestamp as any).epochMilliseconds -
        (b.timestamp as any).epochMilliseconds
    );

  if (calledEvents.length < 2) return null;

  // Compute gaps between consecutive CALLED events
  const gaps: number[] = [];
  for (let i = 1; i < calledEvents.length; i++) {
    const gap = minutesBetween(
      calledEvents[i - 1].timestamp as any,
      calledEvents[i].timestamp as any
    );
    // Filter obviously wrong data (negative, or > 2 hours)
    if (gap > 0 && gap < 120) gaps.push(gap);
  }

  if (gaps.length < 1) return null;

  const avg = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  const variance =
    gaps.reduce((s, g) => s + Math.pow(g - avg, 2), 0) / gaps.length;
  const stdDev = Math.sqrt(variance);

  return { avg, sampleCount: gaps.length, stdDev };
}

/**
 * For a doctor+date, compute prediction for the NEXT patient to be called.
 * Returns null if there's no one waiting.
 */
export async function predictForDoctor(doctorId: number, dateKey: string) {
  // 1. Get same-day queue entries for this doctor
  const appointments = await db.orm.public.Appointment
    .where({ doctorId })
    .all();

  const sameDayAppointments = appointments.filter(
    (a) => toDateKey(a.appointmentDate as any) === dateKey
  );
  const apptIds = new Set(sameDayAppointments.map((a) => a.id));

  const allEntries = await db.orm.public.QueueEntry.all();
  const entries = allEntries
    .filter((e) => apptIds.has(e.appointmentId))
    .sort((a, b) => a.queueNumber - b.queueNumber);

  const waiting = entries.filter((e) => e.status === "WAITING");
  const current = entries.find(
    (e) => e.status === "CALLED" || e.status === "IN_PROGRESS"
  );

  if (waiting.length === 0) {
    return {
      doctorId,
      date: dateKey,
      hasWaiting: false,
      currentServing: current ? current.queueNumber : null,
      waitingCount: 0,
      prediction: null,
      lastUpdated: Temporal.Now.instant().toString(),
    };
  }

  // 2. Historical service time
  const historical = await historicalServiceMinutes(doctorId);

  // 3. Fallback: if no history, use a conservative 12-minute default
  const avgMinutes = historical ? historical.avg : 12;
  const sampleCount = historical ? historical.sampleCount : 0;

  // 4. Count people ahead of the NEXT waiting patient (i.e. everyone waiting)
  const peopleAhead = waiting.length;

  // 5. Current delay: how long since last COMPLETED event today?
  const allEvents = await db.orm.public.QueueEvent.all();
  const entryIdSet = new Set(entries.map((e) => e.id));
  const todayEvents = allEvents
    .filter(
      (e) =>
        entryIdSet.has(e.queueEntryId) &&
        (e.timestamp as any).epochMilliseconds >=
          (Temporal.Now.instant().subtract({ hours: 24 }) as any)
            .epochMilliseconds
    )
    .sort(
      (a, b) =>
        (b.timestamp as any).epochMilliseconds -
        (a.timestamp as any).epochMilliseconds
    );

  const lastCompleted = todayEvents.find((e) => e.eventType === "COMPLETED");
  let currentDelayMinutes = 0;
  if (current) {
    // How long has the current entry been CALLED without completing?
    const calledEvent = todayEvents
      .filter((e) => e.queueEntryId === current.id)
      .find((e) => e.eventType === "CALLED");
    if (calledEvent) {
      const elapsed = minutesBetween(
        calledEvent.timestamp as any,
        Temporal.Now.instant()
      );
      // Any elapsed beyond the average is treated as delay
      currentDelayMinutes = Math.max(0, elapsed - avgMinutes);
    }
  }

  // 6. Predicted minutes for the next waiting patient
  const predictedMinutes = Math.round(
    peopleAhead * avgMinutes + currentDelayMinutes
  );

  // 7. Confidence: based on sample count and variance
  //    Low variance → high confidence. More samples → higher confidence.
  let confidence = 0.3; // floor
  if (historical) {
    // Sample-based factor: 0 → 0.3, 20+ samples → 1.0
    const sampleFactor = Math.min(1, historical.sampleCount / 20);
    // Variance factor: stdDev 0 → 1.0, stdDev 15+ → 0.3
    const varianceFactor = Math.max(0.3, 1 - historical.stdDev / 20);
    confidence = Math.min(0.95, 0.4 + 0.55 * sampleFactor * varianceFactor);
  } else {
    // No history → low confidence, wide uncertainty
    confidence = 0.2;
  }

  // 8. Uncertainty range: wider when confidence is low
  const uncertaintySpread = Math.round(
    (1 - confidence) * avgMinutes * Math.max(1, peopleAhead)
  );
  const predictedMinLow = Math.max(1, predictedMinutes - uncertaintySpread);
  const predictedMaxHigh = predictedMinutes + uncertaintySpread;

  return {
    doctorId,
    date: dateKey,
    hasWaiting: true,
    currentServing: current ? current.queueNumber : null,
    waitingCount: waiting.length,
    prediction: {
      peopleAhead,
      avgServiceMinutes: Math.round(avgMinutes * 10) / 10,
      currentDelayMinutes: Math.round(currentDelayMinutes),
      predictedMinutes,
      predictedRangeMinutes: [predictedMinLow, predictedMaxHigh],
      confidence: Math.round(confidence * 100) / 100,
      basedOnSamples: sampleCount,
    },
    lastUpdated: Temporal.Now.instant().toString(),
  };
}

export async function predictForAppointment(appointmentId: number) {
  const appointment = await db.orm.public.Appointment
    .where({ id: appointmentId })
    .first();

  if (!appointment) {
    throw Object.assign(new Error("Appointment not found"), { status: 404 });
  }

  const allForDoctor = await db.orm.public.Appointment
    .where({ doctorId: appointment.doctorId })
    .all();

  const apptMs = (appointment.appointmentDate as any).epochMilliseconds;
  const apptDate = new Date(apptMs).toISOString().slice(0, 10);

  const sameDay = allForDoctor.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    return new Date(ms).toISOString().slice(0, 10) === apptDate;
  });

  const ahead = sameDay.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    return ms < apptMs && !["CANCELLED", "NO_SHOW"].includes(a.status);
  });

  const historical = await historicalServiceMinutes(appointment.doctorId);
  const avgMinutes = historical ? historical.avg : 12;
  const sampleCount = historical ? historical.sampleCount : 0;

  // Determine the appointment's day
  const now = new Date();
  const nowMs = now.getTime();
  const apptDay = new Date(apptMs);
  apptDay.setHours(0, 0, 0, 0);
  const apptDayMs = apptDay.getTime();

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  const daysUntil = Math.round((apptDayMs - todayMs) / (24 * 60 * 60 * 1000));

  // Doctor's scheduled start time for that day
  const doctor = await db.orm.public.Doctor
    .where({ id: appointment.doctorId })
    .first();

  const doctorStartMs =
    apptDayMs + ((doctor?.visitStartMinute ?? 540) * 60 * 1000);

  const peopleAhead = ahead.length;
  const serviceTimeMs = 60 * 1000;

  // Compute the time until your turn
  let myTurnMs: number;

  if (apptDayMs > todayMs) {
    // Future day: count full days + doctor's start + position
    myTurnMs = doctorStartMs + peopleAhead * serviceTimeMs;
  } else if (apptDayMs === todayMs) {
    // Today: turn comes at doctorStart + position, but not before NOW
    const turnToday = doctorStartMs + peopleAhead * serviceTimeMs;
    myTurnMs = Math.max(nowMs, turnToday);
  } else {
    // Past day
    myTurnMs = nowMs;
  }

  const predictedMinutes = Math.max(
    0,
    Math.round((myTurnMs - nowMs) / 60000)
  );

  let confidence = 0.2;
  if (historical) {
    const sampleFactor = Math.min(1, historical.sampleCount / 20);
    const varianceFactor = Math.max(0.3, 1 - historical.stdDev / 20);
    confidence = Math.min(0.95, 0.4 + 0.55 * sampleFactor * varianceFactor);
  }

  const spread = Math.round(
    (1 - confidence) * avgMinutes * Math.max(1, peopleAhead + 1)
  );
  const predictedMinLow = Math.max(0, predictedMinutes - spread);
  const predictedMaxHigh = predictedMinutes + spread;

  return {
    appointmentId,
    doctorId: appointment.doctorId,
    date: apptDate,
    daysUntil,
    position: peopleAhead + 1,
    totalForDay: sameDay.length,
    doctorStartsInMinutes: Math.max(
      0,
      Math.round((doctorStartMs - nowMs) / 60000)
    ),
    doctorVisitStartMinute: doctor?.visitStartMinute ?? 540,
    doctorVisitEndMinute: doctor?.visitEndMinute ?? 1020,
    prediction: {
      peopleAhead,
      avgServiceMinutes: Math.round(avgMinutes * 10) / 10,
      currentDelayMinutes: 0,
      predictedMinutes,
      predictedRangeMinutes: [predictedMinLow, predictedMaxHigh],
      confidence: Math.round(confidence * 100) / 100,
      basedOnSamples: sampleCount,
    },
  };
}
