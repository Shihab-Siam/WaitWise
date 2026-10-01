import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as announcementService from "../services/announcement.service.ts";

const createSchema = z.object({
  clinicId: z.number().int().positive(),
  message: z.string().min(3).max(280),
  severity: z.enum(["INFO", "WARNING", "CRITICAL"]).optional(),
  activeMinutes: z.number().int().positive().optional(),
});

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = createSchema.parse(req.body);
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
