import "temporal-polyfill/full/global";
import "dotenv/config";
import { db } from "../prisma/db.ts";

async function seedDemo() {
  console.log("Creating demo appointments for today...");

  const demoUser = await db.orm.public.User
    .where({ email: "demo@waitwise.dev" })
    .first();

  if (!demoUser) {
    console.error("demo@waitwise.dev not found");
    process.exit(1);
  }

  const clinics = await db.orm.public.Clinic.all();
  const doctors = await db.orm.public.Doctor.all();

  if (clinics.length < 2 || doctors.length < 3) {
    console.error("Run seed.ts first");
    process.exit(1);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  // Delete today's existing demo appointments
  const existing = await db.orm.public.Appointment
    .where({ patientId: demoUser.id })
    .all();

  const todays = existing.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === todayMs;
  });

  for (const a of todays) {
    await db.orm.public.Appointment.where({ id: a.id }).delete();
  }
  console.log(`Deleted ${todays.length} old demo appointments`);

  // Create new ones
  const configs = [
    { doctor: doctors[0], startMinute: 540, count: 15 },
    { doctor: doctors[1], startMinute: 660, count: 15 },
    { doctor: doctors[2], startMinute: 750, count: 15 },
  ];

  for (const cfg of configs) {
    for (let i = 0; i < cfg.count; i++) {
      const apptMs = todayMs + (cfg.startMinute + i) * 60 * 1000;
      await db.orm.public.Appointment.create({
        patientId: demoUser.id,
        doctorId: cfg.doctor.id,
        clinicId: cfg.doctor.clinicId,
        appointmentDate: Temporal.Instant.fromEpochMilliseconds(apptMs),
        tokenNumber: i + 1,
        status: "BOOKED",
      });
    }
    console.log(`  → ${cfg.count} appointments for ${cfg.doctor.name}`);
  }

  console.log("✅ Demo data ready");
  process.exit(0);
}

seedDemo().catch((err) => {
  console.error("Seed demo failed:", err);
  process.exit(1);
});
