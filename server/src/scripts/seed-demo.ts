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

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  // Delete today's appointments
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

  // For each doctor: create 5 appointments, one per patient, round-robin
  const PATIENTS_PER_DOCTOR = 5;

  for (const doctor of doctors) {
    for (let i = 0; i < PATIENTS_PER_DOCTOR; i++) {
      const patient = patients[i % patients.length];
      const apptMs = todayMs + (doctor.visitStartMinute + i * 60) * 60 * 1000;

      await db.orm.public.Appointment.create({
        patientId: patient.id,
        doctorId: doctor.id,
        clinicId: doctor.clinicId,
        appointmentDate: Temporal.Instant.fromEpochMilliseconds(apptMs),
        tokenNumber: i + 1,
        status: "BOOKED",
      });
    }
    console.log(`  → 5 appointments for ${doctor.name}`);
  }

  console.log("✅ Demo data ready");
  process.exit(0);
}

seedDemo().catch((err) => {
  console.error("Seed demo failed:", err);
  process.exit(1);
});
