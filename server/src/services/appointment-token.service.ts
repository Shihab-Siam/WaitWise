import type { PoolClient } from 'pg';
import { sqlPool } from '../prisma/sql.ts';
import { emitToUser } from '../socket/index.ts';

export type AppointmentShift = 'MORNING' | 'NIGHT';

type AppointmentDbRow = {
  [column: string]: any;
  id: number;
  patientId: number;
  doctorId: number;
  clinicId: number;
  appointmentDate: Date;
  tokenNumber: number;
  status: string;
  shift: AppointmentShift;
  isWalkIn: boolean;
  cancelledAt: Date | null;
};

type Group = { doctorId: number; dateKey: string; shift: AppointmentShift };

export function dhakaDateKey(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('Invalid appointment date.');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function lockName(group: Group): string {
  return `waitwise:appointment-token:${group.doctorId}:${group.dateKey}:${group.shift}`;
}

async function lockGroup(client: PoolClient, group: Group): Promise<void> {
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [lockName(group)]);
}

async function lockGroups(client: PoolClient, groups: Group[]): Promise<void> {
  const unique = new Map(groups.map((g) => [lockName(g), g] as const));
  for (const [, group] of [...unique.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    await lockGroup(client, group);
  }
}

async function loadActiveGroup(client: PoolClient, group: Group, forUpdate = false) {
  const result = await client.query<AppointmentDbRow>(
    `SELECT "id", "patientId", "doctorId", "clinicId", "appointmentDate", "tokenNumber", "status", "shift", "isWalkIn", "cancelledAt"
       FROM public.appointment
      WHERE "doctorId" = $1
        AND ("appointmentDate" AT TIME ZONE 'Asia/Dhaka')::date = $2::date
        AND "shift" = $3
        AND "status" <> 'CANCELLED'
      ORDER BY "appointmentDate" ASC, "createdAt" ASC, "id" ASC${forUpdate ? ' FOR UPDATE' : ''}`,
    [group.doctorId, group.dateKey, group.shift],
  );
  return result.rows;
}

/** Re-number every non-cancelled appointment in one doctor + Dhaka date + shift group.
 * NO_SHOW keeps its original place until staff reissues it; reissue then cancels it. */
async function reindexGroup(client: PoolClient, group: Group) {
  const before = await loadActiveGroup(client, group, true);
  if (before.length === 0) return { before, after: before };

  // Move all rows to unique temporary negative values first, avoiding collisions
  // with the active partial unique index while the final sequence is written.
  await client.query(
    `UPDATE public.appointment SET "tokenNumber" = -"id" WHERE "id" = ANY($1::int[])`,
    [before.map((row) => row.id)],
  );

  for (let index = 0; index < before.length; index += 1) {
    await client.query(
      `UPDATE public.appointment SET "tokenNumber" = $2, "updatedAt" = NOW() WHERE "id" = $1`,
      [before[index].id, index + 1],
    );
  }

  const after = await loadActiveGroup(client, group, true);
  return { before, after };
}

function emitChangedTokens(before: AppointmentDbRow[], after: AppointmentDbRow[]) {
  const nextById = new Map(after.map((row) => [row.id, row] as const));
  for (const previous of before) {
    const next = nextById.get(previous.id);
    if (next && next.tokenNumber !== previous.tokenNumber) {
      emitToUser(previous.patientId, 'appointment:token-updated', {
        appointmentId: previous.id,
        tokenNumber: next.tokenNumber,
        shift: next.shift,
        appointmentDate: next.appointmentDate,
      });
    }
  }
}

async function runTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await sqlPool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* retain original failure */ }
    throw error;
  } finally {
    client.release();
  }
}

/** Return booked patient counts per exact 30-minute appointment slot. */
export async function getAppointmentSlotCounts(doctorId: number, dateKey: string, shift: AppointmentShift) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw Object.assign(new Error('Invalid appointment date.'), { status: 400 });
  }
  const result = await sqlPool.query<{ minute: number; count: string }>(
    `SELECT (EXTRACT(HOUR FROM ("appointmentDate" AT TIME ZONE 'Asia/Dhaka'))::int * 60
              + EXTRACT(MINUTE FROM ("appointmentDate" AT TIME ZONE 'Asia/Dhaka'))::int) AS minute,
            COUNT(*)::text AS count
       FROM public.appointment
      WHERE "doctorId" = $1
        AND ("appointmentDate" AT TIME ZONE 'Asia/Dhaka')::date = $2::date
        AND "shift" = $3
        AND "status" <> 'CANCELLED'
      GROUP BY 1`,
    [doctorId, dateKey, shift],
  );
  return Object.fromEntries(result.rows.map((row) => [String(row.minute), Number(row.count)]));
}

async function insertAppointment(
  client: PoolClient,
  input: {
    patientId: number; doctorId: number; clinicId: number; appointmentDate: Date;
    shift: AppointmentShift; isWalkIn?: boolean;
  },
): Promise<{ id: number; tokenNumber: number; before: AppointmentDbRow[]; after: AppointmentDbRow[] }> {
  const group: Group = {
    doctorId: input.doctorId,
    dateKey: dhakaDateKey(input.appointmentDate),
    shift: input.shift,
  };
  // A 30-minute slot has exactly two seats. This check is protected by the
  // same doctor/date/shift advisory lock as token allocation, so concurrent
  // bookings cannot overfill the slot.
  const slotCount = await client.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM public.appointment
      WHERE "doctorId" = $1
        AND "appointmentDate" >= $2
        AND "appointmentDate" < ($2::timestamptz + INTERVAL '1 minute')
        AND "shift" = $3
        AND "status" <> 'CANCELLED'`,
    [input.doctorId, input.appointmentDate, input.shift],
  );
  if (Number(slotCount.rows[0]?.count ?? 0) >= 2) {
    throw Object.assign(new Error('This time slot is full. Please choose another available time.'), { status: 409 });
  }

  // Insert with a temporary negative token, then reindex the complete group.
  // This is important when a newly booked earlier slot must move ahead of
  // patients who booked later time slots before it.
  const inserted = await client.query<{ [column: string]: any; id: number }>(
    `INSERT INTO public.appointment
      ("patientId", "doctorId", "clinicId", "appointmentDate", "tokenNumber", "status", "isWalkIn", "shift", "createdAt", "updatedAt")
     VALUES ($1, $2, $3, $4, -1, 'BOOKED', $5, $6, NOW(), NOW())
     RETURNING "id"`,
    [input.patientId, input.doctorId, input.clinicId, input.appointmentDate, input.isWalkIn ?? false, input.shift],
  );
  const reindexed = await reindexGroup(client, group);
  const created = reindexed.after.find((row) => row.id === inserted.rows[0].id);
  if (!created) throw new Error('Appointment token allocation failed.');
  return { id: created.id, tokenNumber: created.tokenNumber, before: reindexed.before, after: reindexed.after };
}

export async function createTokenizedAppointment(input: {
  patientId: number; doctorId: number; clinicId: number; appointmentDate: Date;
  shift: AppointmentShift; isWalkIn?: boolean;
}) {
  const group: Group = {
    doctorId: input.doctorId,
    dateKey: dhakaDateKey(input.appointmentDate),
    shift: input.shift,
  };
  const created = await runTransaction(async (client) => {
    await lockGroup(client, group);
    return insertAppointment(client, input);
  });
  emitChangedTokens(created.before, created.after);
  return { id: created.id, tokenNumber: created.tokenNumber };
}

export async function cancelTokenizedAppointment(patientId: number, appointmentId: number) {
  // Initial read identifies the lock key; the row is re-read and locked after the advisory lock.
  const initial = await sqlPool.query<AppointmentDbRow>(
    `SELECT "id", "patientId", "doctorId", "clinicId", "appointmentDate", "tokenNumber", "status", "shift", "isWalkIn", "cancelledAt"
       FROM public.appointment WHERE "id" = $1`, [appointmentId],
  );
  const initialRow = initial.rows[0];
  if (!initialRow) throw Object.assign(new Error('Appointment not found'), { status: 404 });
  const group: Group = {
    doctorId: initialRow.doctorId,
    dateKey: dhakaDateKey(initialRow.appointmentDate),
    shift: initialRow.shift ?? 'MORNING',
  };

  const result = await runTransaction(async (client) => {
    await lockGroup(client, group);
    const selected = await client.query<AppointmentDbRow>(
      `SELECT "id", "patientId", "doctorId", "clinicId", "appointmentDate", "tokenNumber", "status", "shift", "isWalkIn", "cancelledAt"
         FROM public.appointment WHERE "id" = $1 FOR UPDATE`, [appointmentId],
    );
    const appointment = selected.rows[0];
    if (!appointment) throw Object.assign(new Error('Appointment not found'), { status: 404 });
    if (appointment.patientId !== patientId) throw Object.assign(new Error('Not your appointment'), { status: 403 });
    if (['CANCELLED', 'COMPLETED', 'NO_SHOW', 'IN_PROGRESS'].includes(appointment.status)) {
      throw Object.assign(new Error('Cannot cancel this appointment'), { status: 400 });
    }

    await client.query(
      `UPDATE public.appointment SET "status" = 'CANCELLED', "cancelledAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`,
      [appointmentId],
    );

    const queueEntry = await client.query<{ [column: string]: any; id: number }>(
      `UPDATE public."queueEntry" SET "status" = 'CANCELLED', "updatedAt" = NOW()
        WHERE "appointmentId" = $1 AND "status" NOT IN ('COMPLETED', 'CANCELLED') RETURNING "id"`,
      [appointmentId],
    );
    if (queueEntry.rows[0]) {
      await client.query(
        `INSERT INTO public."queueEvent" ("queueEntryId", "eventType", "timestamp", "metadata") VALUES ($1, 'CANCELLED', NOW(), $2)`,
        [queueEntry.rows[0].id, JSON.stringify({ reason: 'PATIENT_CANCELLED' })],
      );
    }

    const reindexed = await reindexGroup(client, group);
    return { before: reindexed.before, after: reindexed.after, patientId: appointment.patientId, group };
  });

  emitChangedTokens(result.before, result.after);
  emitToUser(result.patientId, 'appointment:cancelled', { appointmentId, shift: group.shift });
  return { success: true };
}

export async function reissueTokenizedAppointment(appointmentId: number, doctorId: number) {
  const initial = await sqlPool.query<AppointmentDbRow>(
    `SELECT "id", "patientId", "doctorId", "clinicId", "appointmentDate", "tokenNumber", "status", "shift", "isWalkIn", "cancelledAt"
       FROM public.appointment WHERE "id" = $1`, [appointmentId],
  );
  const oldInitial = initial.rows[0];
  if (!oldInitial || oldInitial.doctorId !== doctorId) {
    throw Object.assign(new Error('Appointment not found'), { status: 404 });
  }

  const newDate = new Date(Date.now() + 30 * 60 * 1000);
  const shift = oldInitial.shift ?? 'MORNING';
  const oldGroup: Group = {
    doctorId, dateKey: dhakaDateKey(oldInitial.appointmentDate), shift,
  };
  const newGroup: Group = { doctorId, dateKey: dhakaDateKey(newDate), shift };

  const result = await runTransaction(async (client) => {
    await lockGroups(client, [oldGroup, newGroup]);
    const oldResult = await client.query<AppointmentDbRow>(
      `SELECT "id", "patientId", "doctorId", "clinicId", "appointmentDate", "tokenNumber", "status", "shift", "isWalkIn", "cancelledAt"
         FROM public.appointment WHERE "id" = $1 FOR UPDATE`, [appointmentId],
    );
    const old = oldResult.rows[0];
    if (!old || old.doctorId !== doctorId) throw Object.assign(new Error('Appointment not found'), { status: 404 });
    if (!['NO_SHOW', 'BOOKED', 'CHECKED_IN', 'WAITING'].includes(old.status)) {
      throw Object.assign(new Error('This appointment cannot receive a reissued token'), { status: 400 });
    }

    const before = await loadActiveGroup(client, oldGroup, true);
    await client.query(
      `UPDATE public.appointment SET "status" = 'CANCELLED', "cancelledAt" = NOW(), "updatedAt" = NOW() WHERE "id" = $1`,
      [appointmentId],
    );
    const q = await client.query<{ [column: string]: any; id: number }>(
      `UPDATE public."queueEntry" SET "status" = 'CANCELLED', "updatedAt" = NOW()
        WHERE "appointmentId" = $1 AND "status" NOT IN ('COMPLETED', 'CANCELLED') RETURNING "id"`,
      [appointmentId],
    );
    if (q.rows[0]) {
      await client.query(
        `INSERT INTO public."queueEvent" ("queueEntryId", "eventType", "timestamp", "metadata") VALUES ($1, 'CANCELLED', NOW(), $2)`,
        [q.rows[0].id, JSON.stringify({ reason: 'STAFF_REISSUED' })],
      );
    }
    const { after } = await reindexGroup(client, oldGroup);
    const fresh = await insertAppointment(client, {
      patientId: old.patientId,
      doctorId: old.doctorId,
      clinicId: old.clinicId,
      appointmentDate: newDate,
      shift,
      isWalkIn: false,
    });
    return { oldBefore: before, oldAfter: after, fresh, patientId: old.patientId };
  });

  emitChangedTokens(result.oldBefore, result.oldAfter);
  emitChangedTokens(result.fresh.before, result.fresh.after);
  emitToUser(result.patientId, 'appointment:token-reissued', {
    oldAppointmentId: appointmentId,
    appointmentId: result.fresh.id,
    tokenNumber: result.fresh.tokenNumber,
    shift,
    appointmentDate: newDate.toISOString(),
  });
  return { newAppointmentId: result.fresh.id, newTokenNumber: result.fresh.tokenNumber };
}
