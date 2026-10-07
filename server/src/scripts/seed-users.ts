import 'temporal-polyfill/full/global';
import "dotenv/config";
import { db } from "../prisma/db.ts";
import bcrypt from "bcrypt";

const DEMO_USERS = [
  { email: "demo@waitwise.dev",     username: "demo_user",      name: "Demo User",    phone: "+8801700000000" },
  { email: "patient1@waitwise.dev", username: "patient_one",   name: "Karim Ahmed",  phone: "+8801700000001" },
  { email: "patient2@waitwise.dev", username: "patient_two",   name: "Fatima Begum", phone: "+8801700000002" },
  { email: "patient3@waitwise.dev", username: "patient_three", name: "Rahim Uddin",  phone: "+8801700000003" },
  { email: "patient4@waitwise.dev", username: "patient_four",  name: "Nasrin Akter", phone: "+8801700000004" },
];

async function seedUsers() {
  console.log("Seeding demo users...");

  const hash = await bcrypt.hash("demo12345", 10);

  for (const u of DEMO_USERS) {
    const exists = await db.orm.public.User.where({ email: u.email }).first();
    if (exists) {
      console.log(`  ✓ ${u.email} already exists`);
      continue;
    }
    await db.orm.public.User.create({
      email: u.email,
      username: u.username,
      passwordHash: hash,
      name: u.name,
      phone: u.phone,
      role: "PATIENT",
    });
    console.log(`  + Created ${u.email}`);
  }

  // Staff user
  const staffEmail = "staff@waitwise.dev";
  let staff = await db.orm.public.User.where({ email: staffEmail }).first();
  if (!staff) {
    staff = await db.orm.public.User.create({
      email: staffEmail,
      username: "demo_staff",
      passwordHash: hash,
      name: "Demo Staff",
      role: "STAFF",
    });
    console.log(`  + Created ${staffEmail}`);
  }

  // Assign staff to the first doctor of the first clinic
  const doctor = (await db.orm.public.Doctor.all())[0];
  if (!doctor) {
    console.error("No doctors found — run seed.ts first");
    process.exit(1);
  }

  const existing = await db.orm.public.StaffAssignment
    .where({ userId: staff.id, doctorId: doctor.id })
    .first();

  if (!existing) {
    await db.orm.public.StaffAssignment.create({
      userId: staff.id,
      clinicId: doctor.clinicId,
      doctorId: doctor.id,
    });
    console.log(`  + Assigned ${staffEmail} → ${doctor.name}`);
  }

  console.log("✅ All demo users ready");
  process.exit(0);
}

seedUsers().catch((err) => {
  console.error("User seed failed:", err);
  process.exit(1);
});
