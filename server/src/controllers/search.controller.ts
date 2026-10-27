import type { Request, Response, NextFunction } from "express";
import { db } from "../prisma/db.ts";

export async function searchClinics(req: Request, res: Response, next: NextFunction) {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    
    const all = await db.orm.public.Clinic.all();
    const filtered = q
      ? all.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.address.toLowerCase().includes(q)
        )
      : all;

    // 1. Calculate pagination math FIRST
    const total = filtered.length;
    const totalPages = Math.ceil(total / limit);
    const skip = (page - 1) * limit;
    
    // 2. Slice the array to get ONLY the clinics for this page
    const pagedClinics = filtered.slice(skip, skip + limit);

    // 3. Only calculate waiting counts for the 10 clinics on this page
    const data = await Promise.all(
      pagedClinics.map(async (c) => {
        const appts = await db.orm.public.Appointment
          .where({ clinicId: c.id })
          .all();
        const ids = new Set(appts.map((a) => a.id));
        const allEntries = await db.orm.public.QueueEntry.all();
        const entries = allEntries.filter((e) => ids.has(e.appointmentId));
        const waiting = entries.filter((e) => e.status === "WAITING");

        return {
          id: c.id,
          name: c.name,
          address: c.address,
          phone: c.phone,
          latitude: c.latitude,
          longitude: c.longitude,
          waitingCount: waiting.length,
        };
      })
    );
    
    // 4. Return the mapped data
    res.json({ data, total, page, limit, totalPages });
  } catch (err) {
    next(err);
  }
}

export async function searchDoctors(req: Request, res: Response, next: NextFunction) {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const spec = String(req.query.specialization || "").trim();
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;

    const all = await db.orm.public.Doctor.all();
    const filtered = all.filter((d) => {
      const matchesText = q ? d.name.toLowerCase().includes(q) : true;
      const matchesSpec = spec
        ? (d.specialization || "").toLowerCase() === spec.toLowerCase()
        : true;
      return matchesText && matchesSpec;
    });

    // 1. Calculate pagination math
    const total = filtered.length;
    const totalPages = Math.ceil(total / limit);
    const skip = (page - 1) * limit;
    
    // 2. Slice to get only this page's doctors
    const pagedDoctors = filtered.slice(skip, skip + limit);

    const clinics = await db.orm.public.Clinic.all();
    const clinicMap = new Map(clinics.map((c) => [c.id, c]));

    const data = pagedDoctors.map((d) => {
      const clinic = clinicMap.get(d.clinicId);
      return {
        id: d.id,
        name: d.name,
        specialization: d.specialization,
        roomNumber: d.roomNumber,
        serviceCharge: d.serviceCharge,
        experienceYears: d.experienceYears,
        education: d.education,
        clinicId: d.clinicId,
        clinicName: clinic?.name ?? "",
        clinicAddress: clinic?.address ?? "",
      };
    });

    res.json({ data, total, page, limit, totalPages });
  } catch (err) {
    next(err);
  }
}

export async function listSpecializations(_req: Request, res: Response, next: NextFunction) {
  try {
    const all = await db.orm.public.Doctor.all();
    const set = new Set<string>();
    for (const d of all) {
      if (d.specialization) set.add(d.specialization);
    }
    res.json({ data: Array.from(set).sort() });
  } catch (err) {
    next(err);
  }
}
