import 'temporal-polyfill/full/global';
import "dotenv/config";
import { db } from "../prisma/db.ts";

// Helper: minutes from midnight → "HH:MM" for log readability
function hm(m: number): string {
  const h = Math.floor(m / 60);
  const mm = (m % 60).toString().padStart(2, "0");
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${mm} ${ampm}`;
}

async function seed() {
  console.log("Seeding Chittagong clinics + 15 doctors (dual shift)...");

  const existing = await db.orm.public.Clinic.all();
  if (existing.length > 0) {
    console.log(`⚠️  Already has ${existing.length} clinic(s). Skipping.`);
    process.exit(0);
  }

  // ── 3 Real Clinics (Chittagong) ──
  const popular = await db.orm.public.Clinic.create({
    name: "Popular Diagnostic Centre Ltd. (Chattogram Branch)",
    address: "20/B K. B. Fazlul Kader Road, Panchlaish, Chattogram",
    phone: "+8809666787810",
    latitude: 22.36091,
    longitude: 91.83177,
    category: "Diagnostic Center",
    area: "Panchlaish",
    generalHours: "07:00 AM - 11:00 PM",
    notes: "Diagnostic & consultation services",
    rating: 3.6,
    ratingCount: 248,
  });

  const ibnsina = await db.orm.public.Clinic.create({
    name: "Ibn Sina Diagnostic & Consultation Center, Chattogram",
    address: "H#12/A, Road#02, Katalganj R/A, Panchlaish, Chattogram",
    phone: "+8809610009622",
    latitude: 22.36329,
    longitude: 91.83577,
    category: "Diagnostic & Consultation",
    area: "Panchlaish",
    generalHours: "07:00 AM - 11:00 PM",
    notes: "Diagnostic, lab & consultation services",
    rating: 4.2,
    ratingCount: 223,
  });

  const cscr = await db.orm.public.Clinic.create({
    name: "CSCR Hospital & Diagnostic, Chattogram",
    address: "1675/A, O.R. Nizam Road, Chattogram",
    phone: "+8801887656565",
    latitude: 22.35893,
    longitude: 91.8235,
    category: "Hospital & Diagnostic",
    area: "O.R. Nizam Road",
    generalHours: "24 hours / hospital service",
    notes: "Hospital, diagnostic & consultation services",
    rating: 3.4,
    ratingCount: 472,
  });

  // ── POPULAR DIAGNOSTIC — 5 doctors ──

  await db.orm.public.Doctor.create({
    name: "Prof. Dr. S. M. Ali Haider",
    specialization: "Gastroenterology",
    phone: "+8809666787810",
    roomNumber: "504",
    clinicId: popular.id,
    experienceYears: 22,
    education: "MBBS, FCPS (Medicine), MD (Gastroenterology), FRCP (Glasgow), MACG (USA)",
    designation: "Professor, Gastroenterology; Chattogram Medical College & Hospital",
    visitingDays: "Sat-Thu",
    offDay: "Friday",
    serviceCharge: 1200,
    feeNote: "First consultation; follow-up/report fees may differ",
    visitStartMinute: 540,     // 09:00
    visitEndMinute: 780,       // 13:00
    nightStartMinute: 1140,    // 19:00
    nightEndMinute: 1320,      // 22:00
  } as any);

  await db.orm.public.Doctor.create({
    name: "Prof. Dr. Kanak Kanti Barua",
    specialization: "Neurosurgery",
    phone: "+8809666787810",
    roomNumber: "N/A",
    clinicId: popular.id,
    experienceYears: 25,
    education: "MBBS, FCPS (Surgery), MS (Neurosurgery), PhD, FICS",
    designation: "Professor & Head, Neurosurgery; BSMMU Hospital",
    visitingDays: "Friday",
    offDay: "Sat-Thu",
    serviceCharge: 1500,
    feeNote: "Confirm at appointment",
    visitStartMinute: 480,     // 08:00
    visitEndMinute: 660,       // 11:00
    nightStartMinute: 1200,    // 20:00
    nightEndMinute: 1380,      // 23:00
  } as any);

  await db.orm.public.Doctor.create({
    name: "Prof. Dr. Md. Saiful Hoque",
    specialization: "General / Laparoscopic / Colorectal Surgery",
    phone: "+8809666787810",
    roomNumber: "N/A",
    clinicId: popular.id,
    experienceYears: 20,
    education: "MBBS, FCPS (Surgery), FMAS (India), FRCS (Glasgow, UK)",
    designation: "Professor & Head, Surgery; Chattogram Medical College & Hospital",
    visitingDays: "Sat-Thu",
    offDay: "Friday",
    serviceCharge: 1000,
    feeNote: "Confirm at appointment",
    visitStartMinute: 600,     // 10:00
    visitEndMinute: 780,       // 13:00
    nightStartMinute: 1080,    // 18:00
    nightEndMinute: 1260,      // 21:00
  } as any);

  await db.orm.public.Doctor.create({
    name: "Dr. Pankaj Kumar Chowdhury",
    specialization: "ENT",
    phone: "+8809666787810",
    roomNumber: "N/A",
    clinicId: popular.id,
    experienceYears: 12,
    education: "FCPS (ENT), DLO",
    designation: "Assistant Professor, ENT; Chattogram Medical College & Hospital",
    visitingDays: "Sun-Thu & Sat",
    offDay: "Friday",
    serviceCharge: 800,
    feeNote: "Confirm at appointment",
    visitStartMinute: 570,     // 09:30
    visitEndMinute: 750,       // 12:30
    nightStartMinute: 1170,    // 19:30
    nightEndMinute: 1350,      // 22:30
  } as any);

  await db.orm.public.Doctor.create({
    name: "Prof. Dr. Anupam Barua",
    specialization: "Medicine & Hematology",
    phone: "+8809666787810",
    roomNumber: "N/A",
    clinicId: popular.id,
    experienceYears: 18,
    education: "MBBS, FCPS (Hematology), MD (Internal Medicine)",
    designation: "Professor; Chattogram Medical College & Hospital",
    visitingDays: "Sun-Wed & Sat",
    offDay: "Thu-Fri",
    serviceCharge: 1000,
    feeNote: "Confirm at appointment",
    visitStartMinute: 510,     // 08:30
    visitEndMinute: 690,       // 11:30
    nightStartMinute: 1230,    // 20:30
    nightEndMinute: 1380,      // 23:00
  } as any);

  // ── IBN SINA — 5 doctors ──

  await db.orm.public.Doctor.create({
    name: "Dr. S. M. Muizzul Akbar Chowdhury",
    specialization: "Cardiology & Medicine",
    phone: "+8809610009622",
    roomNumber: "407",
    clinicId: ibnsina.id,
    experienceYears: 15,
    education: "MBBS, MD (Cardiology)",
    designation: "Associate Professor; Chattagram Maa-O-Shishu Hospital Medical College",
    visitingDays: "Sun, Tue & Thu",
    offDay: "Mon, Wed & Fri",
    serviceCharge: 1000,
    feeNote: "Confirm with Ibn Sina",
    visitStartMinute: 540,     // 09:00
    visitEndMinute: 720,       // 12:00
    nightStartMinute: 1110,    // 18:30
    nightEndMinute: 1290,      // 21:30
  } as any);

  await db.orm.public.Doctor.create({
    name: "Dr. Md. Mozaherul Islam",
    specialization: "Orthopedic Surgery",
    phone: "+8809610009622",
    roomNumber: "809",
    clinicId: ibnsina.id,
    experienceYears: 14,
    education: "MBBS, BCS (Health), AO (Basic), MS (Orthosurgery)",
    designation: "Associate Professor; Chattogram Medical College & Hospital",
    visitingDays: "Sun, Tue & Thu",
    offDay: "Tue, Thu & Fri",
    serviceCharge: 1000,
    feeNote: "Confirm with Ibn Sina",
    visitStartMinute: 660,     // 11:00
    visitEndMinute: 840,       // 14:00
    nightStartMinute: 1140,    // 19:00
    nightEndMinute: 1320,      // 22:00
  } as any);

  await db.orm.public.Doctor.create({
    name: "Dr. Dev Protim Barua",
    specialization: "Dermatology",
    phone: "+8809610009622",
    roomNumber: "703",
    clinicId: ibnsina.id,
    experienceYears: 10,
    education: "MBBS, BCS (Health), MD (Dermatology)",
    designation: "Consultant; Chattogram Medical College Hospital",
    visitingDays: "Sun-Thu",
    offDay: "Friday",
    serviceCharge: 800,
    feeNote: "Confirm with Ibn Sina",
    visitStartMinute: 480,     // 08:00
    visitEndMinute: 660,       // 11:00
    nightStartMinute: 1080,    // 18:00
    nightEndMinute: 1230,      // 20:30
  } as any);

  await db.orm.public.Doctor.create({
    name: "Dr. Syeda Shirin Akter",
    specialization: "Gynecology & Obstetrics / Infertility",
    phone: "+8809610009622",
    roomNumber: "509",
    clinicId: ibnsina.id,
    experienceYears: 12,
    education: "MBBS, BCS (Health), DGO (Obs & Gynae)",
    designation: "Consultant, Infertility Dept; Chattogram Medical College & Hospital",
    visitingDays: "Sun, Tue & Thu",
    offDay: "Sat, Mon, Wed & Fri",
    serviceCharge: 900,
    feeNote: "Confirm with Ibn Sina",
    visitStartMinute: 600,     // 10:00
    visitEndMinute: 810,       // 13:30
    nightStartMinute: 1170,    // 19:30
    nightEndMinute: 1350,      // 22:30
  } as any);

  await db.orm.public.Doctor.create({
    name: "Dr. Marina Arjumand",
    specialization: "Nephrology / Kidney & Medicine",
    phone: "+8809610009622",
    roomNumber: "602",
    clinicId: ibnsina.id,
    experienceYears: 11,
    education: "MBBS (Gold Medalist), BCS (Health), MCPS (Medicine), MD (Nephrology)",
    designation: "Consultant; Chattogram Medical College Hospital",
    visitingDays: "Sun, Tue & Thu",
    offDay: "Sun, Tue, Thu & Fri",
    serviceCharge: 1000,
    feeNote: "Confirm with Ibn Sina",
    visitStartMinute: 540,     // 09:00
    visitEndMinute: 720,       // 12:00
    nightStartMinute: 1200,    // 20:00
    nightEndMinute: 1320,      // 22:00
  } as any);

  // ── CSCR — 5 doctors ──

  await db.orm.public.Doctor.create({
    name: "Prof. Dr. Md. Hasanuzzaman",
    specialization: "Neurology",
    phone: "+8801887656565",
    roomNumber: "N/A",
    clinicId: cscr.id,
    experienceYears: 20,
    education: "MBBS, FCPS (Medicine), MD (Neurology)",
    designation: "Professor & Head, Neurology; Chattogram Medical College & Hospital",
    visitingDays: "Sat-Wed",
    offDay: "Thu & Fri",
    serviceCharge: 1200,
    feeNote: "Confirm with CSCR",
    visitStartMinute: 510,     // 08:30
    visitEndMinute: 750,       // 12:30
    nightStartMinute: 1080,    // 18:00
    nightEndMinute: 1260,      // 21:00
  } as any);

  await db.orm.public.Doctor.create({
    name: "Dr. Shamim Boksha",
    specialization: "Gastroenterology / Hepatology",
    phone: "+8801887656565",
    roomNumber: "506",
    clinicId: cscr.id,
    experienceYears: 14,
    education: "MBBS, FCPS (Medicine), MD (Gastroenterology)",
    designation: "Consultant, Gastroenterology; National Hospital, Chittagong",
    visitingDays: "Tue & Wed",
    offDay: "Other days not listed",
    serviceCharge: 1000,
    feeNote: "Confirm with CSCR",
    visitStartMinute: 630,     // 10:30
    visitEndMinute: 810,       // 13:30
    nightStartMinute: 1140,    // 19:00
    nightEndMinute: 1350,      // 22:30
  } as any);

  await db.orm.public.Doctor.create({
    name: "Prof. Dr. Mohammad Ibrahim Chowdhury",
    specialization: "Cardiology",
    phone: "+8801887656565",
    roomNumber: "N/A",
    clinicId: cscr.id,
    experienceYears: 19,
    education: "MBBS, FCPS (Medicine), D-CARD, MD (Cardiology)",
    designation: "Associate Professor, Cardiology; Chattogram Medical College & Hospital",
    visitingDays: "Sat-Wed",
    offDay: "Thu & Fri",
    serviceCharge: 1200,
    feeNote: "Confirm with CSCR",
    visitStartMinute: 540,     // 09:00
    visitEndMinute: 780,       // 13:00
    nightStartMinute: 1200,    // 20:00
    nightEndMinute: 1380,      // 23:00
  } as any);

  await db.orm.public.Doctor.create({
    name: "Prof. Dr. Sahena Akhtar",
    specialization: "Gynecology & Obstetrics",
    phone: "+8801887656565",
    roomNumber: "N/A",
    clinicId: cscr.id,
    experienceYears: 24,
    education: "MBBS (Chittagong Medical College), DGO, FCPS (OBGYN)",
    designation: "Professor / Principal; Chattogram Medical College & Hospital",
    visitingDays: "Sat-Thu",
    offDay: "Friday",
    serviceCharge: 1200,
    feeNote: "Confirm with CSCR",
    visitStartMinute: 480,     // 08:00
    visitEndMinute: 690,       // 11:30
    nightStartMinute: 1110,    // 18:30
    nightEndMinute: 1290,      // 21:30
  } as any);

  await db.orm.public.Doctor.create({
    name: "Dr. S. M. Tareq Uddin Ahmed",
    specialization: "ENT",
    phone: "+8801887656565",
    roomNumber: "418",
    clinicId: cscr.id,
    experienceYears: 11,
    education: "MBBS, FCPS (ENT)",
    designation: "Assistant Professor, ENT; Chattogram Medical College & Hospital",
    visitingDays: "Sun-Thu & Sat",
    offDay: "Friday",
    serviceCharge: 900,
    feeNote: "Confirm with CSCR",
    visitStartMinute: 600,     // 10:00
    visitEndMinute: 780,       // 13:00
    nightStartMinute: 1140,    // 19:00
    nightEndMinute: 1320,      // 22:00
  } as any);

  // ── Media (video per clinic) ──
  await db.orm.public.Media.create({
    targetType: "Clinic",
    targetId: popular.id,
    url: "https://www.youtube.com/watch?v=jQw4w9WgXcQ",
    type: "VIDEO",
  } as any);
  await db.orm.public.Media.create({
    targetType: "Clinic",
    targetId: ibnsina.id,
    url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
    type: "VIDEO",
  } as any );
  await db.orm.public.Media.create({
    targetType: "Clinic",
    targetId: cscr.id,
    url: "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    type: "VIDEO",
  } as any);

  // Print a schedule table so you can eyeball it
  const all = await db.orm.public.Doctor.all();
  console.log("\n📅 Doctor schedules (morning / night):");
  for (const d of all) {
    console.log(
      `   ${d.name.padEnd(42)} ${hm((d as any).visitStartMinute)}–${hm((d as any).visitEndMinute)}  |  ` +
      `${hm((d as any).nightStartMinute ?? 1200)}–${hm((d as any).nightEndMinute ?? 1380)}`
    );
  }

  console.log("\n✅ Seeded 3 clinics, 15 doctors (dual shift), 3 media");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
