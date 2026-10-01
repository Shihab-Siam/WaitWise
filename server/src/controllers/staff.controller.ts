import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as staffService from "../services/staff.service.ts";
import * as queueService from "../services/queue.service.ts";
import * as staffQueueV2 from "../services/staff-queue-v2.service.ts";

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

export async function getQueueV2(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = Number(req.query.doctorId);
    if (!doctorId) {
      res.status(400).json({ error: "doctorId required" });
      return;
    }
    const data = await staffQueueV2.getStaffQueueV2(doctorId);
    res.json(data);
  } catch (err) {
    next(err);
  }
}
