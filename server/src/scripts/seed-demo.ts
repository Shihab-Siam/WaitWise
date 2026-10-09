import "temporal-polyfill/full/global";
import "dotenv/config";
import { db } from "../prisma/db.ts";

const PATIENTS_PER_DOCTOR = 4;      // 3 ahead + room for you to be #4
const GAP_MS = 12 * 60 * 1000;
const BUFFER_MS = 15 * 60 * 1000;
const MORNING_HOUR_CUTOFF = 15;

function minuteOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}
function label(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, "0")} ${ampm}`;
}

async function seedDemo() {
  console.log("Creating demo appointments for today...");

  const users = await db.orm.public.User.all();
  const patients = users.filter((u) => u.role === "PATIENT");
  if (patients.length < 5) {
    console.error("Need 5+ patients. Run seed-users.ts first.");
    process.exit(1);
  }

  const doctors = await db.orm.public.Doctor.all();
  if (doctors.length < 15) {
    console.error("Need 15 doctors. Run seed.ts first.");
    process.exit(1);
  }

  const now = new Date();
  const shift: "MORNING" | "NIGHT" =
    now.getHours() < MORNING_HOUR_CUTOFF ? "MORNING" : "NIGHT";

  const first = new Date(now.getTime() + BUFFER_MS);
  first.setSeconds(0, 0);
  first.setMinutes(Math.ceil(first.getMinutes() / 15) * 15);
  const baseMs = first.getTime();
  const baseMin = minuteOfDay(first);

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayMs = todayStart.getTime();

const allAppts = await db.orm.public.Appointment.all();
const todays = allAppts.filter((a) => {
  const ms = (a.appointmentDate as any).epochMilliseconds;
  const dt = new Date(ms);
  dt.setHours(0, 0, 0, 0);
  return dt.getTime() === todayMs;
});

// Clear dependent rows first (FK order matters).
// 1. Notifications
const allNotifs = await db.orm.public.Notification.all();
const notifsToDelete = allNotifs.filter((n: any) =>
  todays.some((a) => a.id === n.appointmentId)
);
for (const n of notifsToDelete) {
  await db.orm.public.Notification.where({ id: (n as any).id }).delete();
}

// 2. Queue events and queue entries
const allEntries = await db.orm.public.QueueEntry.all();
const entryIdsToDelete = new Set(
  allEntries
    .filter((e) => todays.some((a) => a.id === e.appointmentId))
    .map((e) => e.id)
);
const allEvents = await db.orm.public.QueueEvent.all();
for (const ev of allEvents) {
  if (entryIdsToDelete.has((ev as any).queueEntryId)) {
    await db.orm.public.QueueEvent.where({ id: (ev as any).id }).delete();
  }
}
for (const e of allEntries) {
  if (entryIdsToDelete.has(e.id)) {
    await db.orm.public.QueueEntry.where({ id: e.id }).delete();
  }
}

// 3. Delay reports
const allReports = await db.orm.public.DelayReport.all();
for (const r of allReports) {
  if (todays.some((a) => a.id === (r as any).appointmentId)) {
    await db.orm.public.DelayReport.where({ id: (r as any).id }).delete();
  }
}

// 4. Finally the appointments
for (const a of todays) {
  await db.orm.public.Appointment.where({ id: a.id }).delete();
}
  console.log(`Deleted ${todays.length} old demo appointments`);

  // Extend each doctor's window to fit the seeded times
  for (const doctor of doctors) {
    const d = doctor as any;
    if (shift === "MORNING") {
      const newStart = Math.min(d.visitStartMinute ?? baseMin - 15, baseMin - 15);
      const newEnd = Math.max(d.visitEndMinute ?? baseMin + 90, baseMin + 90);
      await db.orm.public.Doctor.where({ id: doctor.id }).update({
        visitStartMinute: Math.max(0, newStart),
        visitEndMinute: Math.min(24 * 60 - 1, newEnd),
      } as any);
    } else {
      const newStart = Math.min(d.nightStartMinute ?? baseMin - 15, baseMin - 15);
      const newEnd = Math.max(d.nightEndMinute ?? baseMin + 90, baseMin + 90);
      await db.orm.public.Doctor.where({ id: doctor.id }).update({
        nightStartMinute: Math.max(0, newStart),
        nightEndMinute: Math.min(24 * 60 - 1, newEnd),
      } as any);
    }
  }

  for (const doctor of doctors) {
    for (let i = 0; i < PATIENTS_PER_DOCTOR; i++) {
      const patient = patients[i % patients.length];
      const apptMs = baseMs + i * GAP_MS;

      await db.orm.public.Appointment.create({
        patientId: patient.id,
        doctorId: doctor.id,
        clinicId: doctor.clinicId,
        appointmentDate: Temporal.Instant.fromEpochMilliseconds(apptMs),
        tokenNumber: i + 1,
        status: "BOOKED",
        shift,
      } as any);
    }
  }

  // Mark first patient IN_PROGRESS so there's a live "Now Serving" card
  for (const doctor of doctors) {
    const all = await db.orm.public.Appointment.where({ doctorId: doctor.id }).all();
    const active = all
      .filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const dt = new Date(ms);
        dt.setHours(0, 0, 0, 0);
        return dt.getTime() === todayMs;
      })
      .sort((a, b) => a.tokenNumber - b.tokenNumber);

    if (active[0]) {
      await db.orm.public.Appointment
        .where({ id: active[0].id })
        .update({ status: "IN_PROGRESS" });
    }
  }

  console.log(`\n🕐 Current time:      ${now.toLocaleTimeString()}`);
  console.log(`📌 Active shift:      ${shift === "MORNING" ? "☀️  MORNING" : "🌙 NIGHT"}`);
  console.log(`📌 First appointment: ${label(baseMin)}`);
  console.log(`📌 ${PATIENTS_PER_DOCTOR} patients per doctor, 12 min apart`);

  // Show Dr. Haider's queue since that's your demo doctor
  const haider = doctors.find((d) => d.name.includes("Ali Haider"));
  if (haider) {
    console.log(`\n👨‍⚕️ Prof. Dr. S. M. Ali Haider's queue:`);
    const all = await db.orm.public.Appointment
      .where({ doctorId: haider.id })
      .all();
    const sorted = all
      .filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const dt = new Date(ms);
        dt.setHours(0, 0, 0, 0);
        return dt.getTime() === todayMs;
      })
      .sort((a, b) => a.tokenNumber - b.tokenNumber);

    for (const a of sorted) {
      const t = new Date((a.appointmentDate as any).epochMilliseconds);
      console.log(
        `     #${a.tokenNumber}  ${t.toLocaleTimeString()}  ${a.status}`
      );
    }
    console.log(
      `\n   👉 You will book slot #${PATIENTS_PER_DOCTOR + 1} during the demo`
    );
  }

  console.log(`\n✅ Seeded ${PATIENTS_PER_DOCTOR} appointments × ${doctors.length} doctors`);
  process.exit(0);
}

seedDemo().catch((err) => {
  console.error("Seed demo failed:", err);
  process.exit(1);
});

