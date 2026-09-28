import 'temporal-polyfill/full/global';
import "dotenv/config";
import { db } from "../prisma/db.ts";

async function seed() {
  console.log("Seeding clinics + doctors...");

  const existingClinics = await db.orm.public.Clinic.all();
  if (existingClinics.length > 0) {
    console.log(`⚠️  Database already has ${existingClinics.length} clinic(s). Skipping seed.`);
    process.exit(0);
  }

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
    experienceYears: 12,
    education: "MBBS, FCPS (Medicine), Dhaka Medical College",
    serviceCharge: 500,
    visitStartMinute: 540,
    visitEndMinute: 660,
  });

  await db.orm.public.Doctor.create({
    name: "Dr. Kamal Hossain",
    specialization: "Cardiology",
    phone: "+8801700000012",
    roomNumber: "405",
    clinicId: clinic1.id,
    experienceYears: 18,
    education: "MBBS, MD (Cardiology), BSMMU",
    serviceCharge: 800,
    visitStartMinute: 660,
    visitEndMinute: 840,
  });

  await db.orm.public.Doctor.create({
    name: "Dr. Nusrat Jahan",
    specialization: "Dermatology",
    phone: "+8801700000013",
    roomNumber: "204",
    clinicId: clinic2.id,
    experienceYears: 8,
    education: "MBBS, DDV (Dermatology), Apollo Hospitals",
    serviceCharge: 600,
    visitStartMinute: 750,
    visitEndMinute: 900,
  });

  await db.orm.public.Media.create({
    targetType: "Clinic",
    targetId: clinic1.id,
    url: "https://www.youtube.com/watch?v=jQw4w9WgXcQ",
    type: "VIDEO",
  });

  await db.orm.public.Media.create({
    targetType: "Clinic",
    targetId: clinic2.id,
    url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    type: "VIDEO",
  });

  console.log("✅ Seeded 2 clinics, 3 doctors, 2 media");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
