import { db } from "../prisma/db.ts";

export async function listClinics(page = 1, limit = 10) {
  const skip = (page - 1) * limit;

  const all = await db.orm.public.Clinic
    .orderBy((c) => c.name.asc())
    .all();

  const total = all.length;
  const paged = all.slice(skip, skip + limit);

  return {
    data: paged,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export async function getClinicById(id: number) {
  const clinic = await db.orm.public.Clinic.where({ id }).first();
  if (!clinic) {
    throw Object.assign(new Error("Clinic not found"), { status: 404 });
  }
  return clinic;
}

export async function listDoctorsByClinic(clinicId: number) {
  return db.orm.public.Doctor
    .where({ clinicId })
    .orderBy((d) => d.name.asc())
    .all();          // ← add this
}

export async function listAllDoctors() {
  return db.orm.public.Doctor
    .orderBy((d) => d.name.asc())
    .all();          // ← add this
}
