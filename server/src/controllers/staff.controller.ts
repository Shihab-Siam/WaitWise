import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as staffService from "../services/staff.service.ts";
import * as queueService from "../services/queue.service.ts";

const querySchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function getQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    const data = await staffService.getStaffQueue(parsed.doctorId, parsed.date);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function callNext(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    const staffId = (req as any).user.sub;
    await queueService.advanceQueue(parsed.doctorId, parsed.date, staffId);
    const full = await staffService.getStaffQueue(parsed.doctorId, parsed.date);
    res.json(full);
  } catch (err) {
    next(err);
  }
}

export async function completeOnly(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    const result = await staffService.completeOnly(parsed.doctorId, parsed.date);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function skip(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    const result = await staffService.skipCurrent(parsed.doctorId, parsed.date);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function start(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    const result = await staffService.startService(parsed.doctorId, parsed.date);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
