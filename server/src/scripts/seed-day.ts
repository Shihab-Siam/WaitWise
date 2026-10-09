import "temporal-polyfill/full/global";
import "dotenv/config";
import { db } from "../prisma/db.ts";

async function main() {
  const target = new Date();
  target.setHours(0, 0, 0, 0);
  const targetMs = target.getTime();

  console.log(`Seeding appointments for ${target.toDateString()}`);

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

  // Delete today's existing appointments first
  const all = await db.orm.public.Appointment.all();
  const todays = all.filter((a) => {
    const ms = (a.appointmentDate as any).epochMilliseconds;
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime() === targetMs;
  });
  for (const a of todays) {
    await db.orm.public.Appointment.where({ id: a.id }).delete();
  }
  console.log(`Deleted ${todays.length} old appointments`);

  // Fixed windows (minutes from midnight)
  const MORNING_START = 540;   // 09:00
  const NIGHT_START = 1140;    // 19:00
  const GAP_MIN = 12;

  const MORNING_PATIENTS = 4;
  const NIGHT_PATIENTS = 2;

  for (const doctor of doctors) {
    // ── Morning shift ──
    for (let i = 0; i < MORNING_PATIENTS; i++) {
      const patient = patients[i % patients.length];
      const minute = MORNING_START + i * GAP_MIN;
      const apptMs = targetMs + minute * 60 * 1000;

      await db.orm.public.Appointment.create({
        patientId: patient.id,
        doctorId: doctor.id,
        clinicId: doctor.clinicId,
        appointmentDate: Temporal.Instant.fromEpochMilliseconds(apptMs),
        tokenNumber: i + 1,
        status: "BOOKED",
        shift: "MORNING",
      } as any);
    }

    // ── Night shift ──
    for (let i = 0; i < NIGHT_PATIENTS; i++) {
      const patient = patients[(i + MORNING_PATIENTS) % patients.length];
      const minute = NIGHT_START + i * GAP_MIN;
      const apptMs = targetMs + minute * 60 * 1000;

      await db.orm.public.Appointment.create({
        patientId: patient.id,
        doctorId: doctor.id,
        clinicId: doctor.clinicId,
        appointmentDate: Temporal.Instant.fromEpochMilliseconds(apptMs),
        tokenNumber: i + 1,
        status: "BOOKED",
        shift: "NIGHT",
      } as any);
    }
  }

  console.log(
    `\n✅ ${MORNING_PATIENTS} morning (9:00 onward) + ${NIGHT_PATIENTS} night (19:00 onward) per doctor`
  );

  // Show Dr. Haider's schedule
  const haider = doctors.find((d) => d.name.includes("Ali Haider"));
  if (haider) {
    const all = await db.orm.public.Appointment
      .where({ doctorId: haider.id })
      .all();
    const today = all
      .filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime() === targetMs;
      })
      .sort(
        (a, b) =>
          (a.appointmentDate as any).epochMilliseconds -
          (b.appointmentDate as any).epochMilliseconds
      );

    console.log(`\n📋 Prof. Dr. S. M. Ali Haider's queue for ${target.toDateString()}:`);
    for (const a of today) {
      const t = new Date((a.appointmentDate as any).epochMilliseconds);
      console.log(
        `   ${(a as any).shift === "NIGHT" ? "🌙" : "☀️"} ` +
        `#${a.tokenNumber}  ${t.toLocaleTimeString()}  ${a.status}`
      );
    }
  }

  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
