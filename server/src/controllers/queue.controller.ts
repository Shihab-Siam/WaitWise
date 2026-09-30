import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as queueService from "../services/queue.service.ts";
import * as doctorQueueService from "../services/doctor-queue.service.ts";

const checkInSchema = z.object({
  appointmentId: z.number().int().positive(),
});

const dateSchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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
    const snapshot = await queueService.getQueueSnapshot(
      parsed.doctorId,
      parsed.date
    );
    res.json(snapshot);
  } catch (err) {
    next(err);
  }
}

export async function advance(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = dateSchema.parse(req.query);
    const snapshot = await queueService.advanceQueue(
      parsed.doctorId,
      parsed.date,
      user.sub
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
