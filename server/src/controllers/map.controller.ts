import type { Request, Response, NextFunction } from "express";
import { db } from "../prisma/db.ts";

export async function listClinicsOnMap(_req: Request, res: Response, next: NextFunction) {
  try {
    const clinics = await db.orm.public.Clinic.all();

    const data = clinics
      .filter((c) => c.latitude != null && c.longitude != null)
      .map((c) => ({
        id: c.id,
        name: c.name,
        address: c.address,
        area: c.area,
        category: c.category,
        rating: c.rating,
        ratingCount: c.ratingCount,
        latitude: c.latitude,
        longitude: c.longitude,
      }));

    res.json({ data });
  } catch (err) {
    next(err);
  }
}
