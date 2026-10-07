import { db } from "../prisma/db.ts";

function toDateKey(d: Temporal.Instant): string {
  return new Date((d as any).epochMilliseconds).toISOString().slice(0, 10);
}

function minutesBetween(a: Temporal.Instant, b: Temporal.Instant): number {
  const aMs = (a as any).epochMilliseconds;
  const bMs = (b as any).epochMilliseconds;
  return (bMs - aMs) / 1000 / 60;
}

async function historicalServiceMinutes(
  doctorId: number,
  lookbackDays = 30
): Promise<{ avg: number; sampleCount: number; stdDev: number } | null> {
  const appointments = await db.orm.public.Appointment.where({ doctorId }).all();
  const apptIds = new Set(appointments.map((a) => a.id));

  const allEntries = await db.orm.public.QueueEntry.all();
  const entries = allEntries.filter((e) => apptIds.has(e.appointmentId));
  const entryIds = new Set(entries.map((e) => e.id));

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

  const gaps: number[] = [];
  for (let i = 1; i < calledEvents.length; i++) {
    const gap = minutesBetween(
      calledEvents[i - 1].timestamp as any,
      calledEvents[i].timestamp as any
    );
    if (gap > 0 && gap < 120) gaps.push(gap);
  }
  if (gaps.length < 1) return null;

  const avg = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  const variance = gaps.reduce((s, g) => s + Math.pow(g - avg, 2), 0) / gaps.length;
  const stdDev = Math.sqrt(variance);

  return { avg, sampleCount: gaps.length, stdDev };
}

export async function predictForDoctor(doctorId: number, dateKey: string) {
  const appointments = await db.orm.public.Appointment.where({ doctorId }).all();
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
      reason: "no_waiting_patients",
      lastUpdated: Temporal.Now.instant().toString(),
    };
  }

  const historical = await historicalServiceMinutes(doctorId);
  const avgMinutes = historical ? historical.avg : 12;
  const sampleCount = historical ? historical.sampleCount : 0;

  // Walk-in padding: walk-ins consume more time than scheduled slots
  const doctor = await db.orm.public.Doctor.where({ id: doctorId }).first();
  const walkInPadding = (doctor as any)?.walkInPaddingMinutes ?? 12;
  const walkInsToday = sameDayAppointments.filter(
    (a) => (a as any).isWalkIn === true
  ).length;
  const walkInExtra = walkInsToday * walkInPadding;

  const peopleAhead = waiting.length;
  const allEvents = await db.orm.public.QueueEvent.all();
  const entryIdSet = new Set(entries.map((e) => e.id));
  const todayEvents = allEvents
    .filter(
      (e) =>
        entryIdSet.has(e.queueEntryId) &&
        (e.timestamp as any).epochMilliseconds >=
          (Temporal.Now.instant().subtract({ hours: 24 }) as any).epochMilliseconds
    )
    .sort(
      (a, b) =>
        (b.timestamp as any).epochMilliseconds -
        (a.timestamp as any).epochMilliseconds
    );

  let currentDelayMinutes = 0;
  if (current) {
    const calledEvent = todayEvents
      .filter((e) => e.queueEntryId === current.id)
      .find((e) => e.eventType === "CALLED");
    if (calledEvent) {
      const elapsed = minutesBetween(
        calledEvent.timestamp as any,
        Temporal.Now.instant()
      );
      currentDelayMinutes = Math.max(0, elapsed - avgMinutes);
    }
  }

  const predictedMinutes = Math.round(
    peopleAhead * avgMinutes + currentDelayMinutes + walkInExtra
  );

  let confidence = 0.3;
  if (historical) {
    const sampleFactor = Math.min(1, historical.sampleCount / 20);
    const varianceFactor = Math.max(0.3, 1 - historical.stdDev / 20);
    confidence = Math.min(0.95, 0.4 + 0.55 * sampleFactor * varianceFactor);
  } else {
    confidence = 0.2;
  }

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
      walkInExtraMinutes: Math.round(walkInExtra),
      predictedMinutes,
      predictedRangeMinutes: [predictedMinLow, predictedMaxHigh],
      confidence: Math.round(confidence * 100) / 100,
      basedOnSamples: sampleCount,
    },
    lastUpdated: Temporal.Now.instant().toString(),
  };
}

/**
 * Structured response. Never returns bare null for `prediction`.
 * When there is no active queue yet, returns prediction=null with reason.
 */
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

  const doctor = await db.orm.public.Doctor
    .where({ id: appointment.doctorId })
    .first();

  const nowMs = Date.now();
  const peopleAhead = ahead.length;

  const APPOINTMENT_SPACING_MIN = 15;
  const driftPerPatient = Math.max(0, avgMinutes - APPOINTMENT_SPACING_MIN);
  const totalDrift = peopleAhead * driftPerPatient;

  // Walk-in padding: add extra minutes for every walk-in ahead of you
  const walkInPadding = (doctor as any)?.walkInPaddingMinutes ?? 12;
  const walkInsAhead = ahead.filter((a) => (a as any).isWalkIn === true).length;
  const walkInExtraMin = walkInsAhead * walkInPadding;

  const myTurnMs = apptMs + (totalDrift + walkInExtraMin) * 60 * 1000;

  const minutesUntilAppointment = Math.max(
    0,
    Math.round((apptMs - nowMs) / 60000)
  );

  const daysUntil = Math.round(
    (() => {
      const a = new Date(apptMs);
      a.setHours(0, 0, 0, 0);
      const t = new Date();
      t.setHours(0, 0, 0, 0);
      return (a.getTime() - t.getTime()) / (24 * 60 * 60 * 1000);
    })()
  );

  const base = {
    appointmentId,
    doctorId: appointment.doctorId,
    date: apptDate,
    daysUntil,
    position: peopleAhead + 1,
    totalForDay: sameDay.length,
    scheduledAt: new Date(apptMs).toISOString(),
    minutesUntilAppointment,
    queueDriftMinutes: Math.round(totalDrift),
    walkInPaddingMinutes: Math.round(walkInExtraMin),
    doctorVisitStartMinute: doctor?.visitStartMinute ?? 540,
    doctorVisitEndMinute: doctor?.visitEndMinute ?? 1020,
  };

  // Not yet active — clinic hasn't opened, or all appointments are in the future
  const appointmentStarted = nowMs >= apptMs;
  if (
    peopleAhead === 0 &&
    !appointmentStarted &&
    ["BOOKED", "CHECKED_IN"].includes(appointment.status)
  ) {
    return {
      ...base,
      prediction: null,
      reason: "no_active_queue",
    };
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
    ...base,
    prediction: {
      peopleAhead,
      avgServiceMinutes: Math.round(avgMinutes * 10) / 10,
      currentDelayMinutes: Math.round(totalDrift + walkInExtraMin),
      walkInExtraMinutes: Math.round(walkInExtraMin),
      predictedMinutes,
      predictedRangeMinutes: [predictedMinLow, predictedMaxHigh],
      confidence: Math.round(confidence * 100) / 100,
      basedOnSamples: sampleCount,
    },
    reason: "ok",
  };
}
