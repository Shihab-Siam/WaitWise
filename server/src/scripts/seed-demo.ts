import "temporal-polyfill/full/global";
import "dotenv/config";
import { db } from "../prisma/db.ts";

async function seedDemo() {
  console.log("Creating demo appointments for today...");

  const users = await db.orm.public.User.all();
  const patients = users.filter((u) => u.role === "PATIENT");

  if (patients.length < 5) {
    console.error("Need at least 5 patient users. Run seed-users.ts first.");
    process.exit(1);
  }

  const doctors = await db.orm.public.Doctor.all();
  if (doctors.length < 15) {
    console.error("Need 15 doctors. Run seed.ts first.");
    process.exit(1);
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayStartMs = todayStart.getTime();
  const todayMs = todayStartMs;

  // Delete today's existing appointments
  const allAppts = await db.orm.public.Appointment.all();
  const todays = allAppts.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === todayMs;
  });

  for (const a of todays) {
    await db.orm.public.Appointment.where({ id: a.id }).delete();
  }
  console.log(`Deleted ${todays.length} old demo appointments`);

  const GAP_MS = 12 * 60 * 1000;              // 12 min between patients
  const PATIENTS_PER_DOCTOR = 5;
  const NOW = Date.now();

  for (const doctor of doctors) {
    // Schedule relative to NOW, but not before the doctor's visit window.
    // If the window already started today, use now + 15 min.
    // If the window is in the future, use the window start.
    const windowStartMs = todayStartMs + (doctor.visitStartMinute ?? 540) * 60 * 1000;
    const baseMs = Math.max(windowStartMs, NOW + 15 * 60 * 1000);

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
      });
    }
  }

  // Mark the first appointment for each doctor as IN_PROGRESS,
  // so the staff dashboard shows an active queue.
  for (const doctor of doctors) {
    const all = await db.orm.public.Appointment.where({ doctorId: doctor.id }).all();
    const today = all
      .filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime() === todayStartMs;
      })
      .sort((a, b) => a.tokenNumber - b.tokenNumber);

    if (today[0]) {
      await db.orm.public.Appointment
        .where({ id: today[0].id })
        .update({ status: "IN_PROGRESS" });
    }
  }

  console.log(`✅ Seeded ${PATIENTS_PER_DOCTOR} appointments for ${doctors.length} doctors`);
  console.log(`   First appointment: inside each doctor's visit window for today`);
  process.exit(0);
}

seedDemo().catch((err) => {
  console.error("Seed demo failed:", err);
  process.exit(1);
});
