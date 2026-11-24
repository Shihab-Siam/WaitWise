import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as announcementService from "../services/announcement.service.ts";
import { db } from "../prisma/db.ts";

const createSchema = z.object({
  // Using z.coerce.number() converts strings to numbers automatically
  clinicId: z.coerce.number().int().positive(),
  message: z.string().min(3, "Message is too short").max(280),
  severity: z.enum(["INFO", "WARNING", "CRITICAL"]).optional(),
  activeMinutes: z.coerce.number().int().positive().optional(),
});

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = createSchema.parse(req.body);

    // Staff can only broadcast for a clinic they are assigned to.
    const assignments = await db.orm.public.StaffAssignment
      .where({ userId: user.sub })
      .all();
      
    const allowedClinicIds = new Set(assignments.map((a: any) => Number(a.clinicId)));
    
    if (allowedClinicIds.size === 0 || !allowedClinicIds.has(parsed.clinicId)) {
      res.status(403).json({ error: "You are not assigned to this clinic" });
      return;
    }

    const result = await announcementService.createAnnouncement({
      ...parsed,
      authorId: user.sub,
    });
    res.status(201).json({ announcement: result });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const clinicId = req.query.clinicId ? Number(req.query.clinicId) : undefined;
    const data = await announcementService.listActiveAnnouncements(clinicId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const id = Number(req.params.id);
    await announcementService.deleteAnnouncement(id, user.sub);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
