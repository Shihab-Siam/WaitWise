import 'temporal-polyfill/full/global';

import "dotenv/config";
import { db } from "../prisma/db.ts";

async function seed() {
  console.log("Seeding clinics + doctors...");

  const clinic1 = await db.orm.public.Clinic.create({
    name: "WaitWise Medical Center",
    address: "12 Gulshan Avenue, Dhaka",
    phone: "+8801700000001",
    latitude: 23.7806,
    longitude: 90.4155,
  });

  const clinic2 = await db.orm.public.Clinic.create({
    name: "Popular Diagnostic Dhanmondi",
    address: "House 16, Road 2, Dhanmondi, Dhaka",
    phone: "+8801700000002",
    latitude: 23.7465,
    longitude: 90.3760,
  });

  await db.orm.public.Doctor.create({
    name: "Dr. Ayesha Rahman",
    specialization: "General Medicine",
    phone: "+8801700000011",
    roomNumber: "301",
    clinicId: clinic1.id,
  });

  await db.orm.public.Doctor.create({
    name: "Dr. Kamal Hossain",
    specialization: "Cardiology",
    phone: "+8801700000012",
    roomNumber: "405",
    clinicId: clinic1.id,
  });

  await db.orm.public.Doctor.create({
    name: "Dr. Nusrat Jahan",
    specialization: "Dermatology",
    phone: "+8801700000013",
    roomNumber: "204",
    clinicId: clinic2.id,
  });

  console.log("✅ Seeded 2 clinics and 3 doctors");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});