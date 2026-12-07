import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as queueService from "../services/queue.service.ts";
import { db } from "../prisma/db.ts";
import * as doctorQueueService from "../services/doctor-queue.service.ts";
import * as queueEngine from "../services/queue-engine.service.ts";

const checkInSchema = z.object({
  appointmentId: z.number().int().positive(),
});

const dateSchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  shift: z.enum(["MORNING", "NIGHT"]).default("MORNING"),
});

export async function checkIn(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = checkInSchema.parse(req.body);
    const entry = await queueService.checkIn(user.sub, parsed.appointmentId);
    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
}

export async function status(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = dateSchema.parse(req.query);
    const snapshot = await queueEngine.getQueue(
      parsed.doctorId,
      parsed.date,
      parsed.shift
    );
    // Public queue status must not disclose patient names or phone numbers.
    res.json({
      ...snapshot,
      tokens: snapshot.tokens.map((token: any) => ({
        appointmentId: token.appointmentId,
        tokenNumber: token.tokenNumber,
        shift: token.shift,
        liveStatus: token.liveStatus,
        statusLabel: token.statusLabel,
        estimatedWaitMinutes: token.estimatedWaitMinutes,
        delaySeconds: token.delaySeconds,
        position: token.position,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function advance(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = dateSchema.parse(req.query);
    const assignments = await db.orm.public.StaffAssignment.where({ userId: user.sub }).all();
    if (!assignments.some((assignment: any) => assignment.doctorId === parsed.doctorId)) {
      throw Object.assign(new Error("Not assigned to this doctor"), { status: 403 });
    }
    const snapshot = await queueEngine.callNext(
      parsed.doctorId,
      parsed.date,
      parsed.shift
    );
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
}

export async function doctorQueue(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const user = (req as any).user;
    const doctorId = Number(req.params.doctorId);
    const data = await doctorQueueService.getDoctorQueueForPatient(
      doctorId,
      user.sub
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}
