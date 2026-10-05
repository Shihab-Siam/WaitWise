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

  const now = new Date();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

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

  const GAP_MS = 15 * 60 * 1000; // 15 min between patients
  const PATIENTS_PER_DOCTOR = 5;

  for (const doctor of doctors) {
    // Doctor's window start on today
    const windowStartMs = todayMs + doctor.visitStartMinute * 60 * 1000;

    // Base: whichever is later — the doctor's window start, OR 30 min from now
    const baseMs = Math.max(windowStartMs, now.getTime() + 30 * 60 * 1000);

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

  console.log(`✅ Seeded 5 appointments for ${doctors.length} doctors`);
  console.log(`   First appointment: 30 min from now, then every 15 min`);
  process.exit(0);
}

seedDemo().catch((err) => {
  console.error("Seed demo failed:", err);
  process.exit(1);
});
