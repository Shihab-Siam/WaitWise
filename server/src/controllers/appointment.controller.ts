import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as appointmentService from "../services/appointment.service.ts";

const bookSchema = z.object({
  doctorId: z.number().int().positive(),
  clinicId: z.number().int().positive(),
  appointmentDate: z.string().min(1),
});

export async function book(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = bookSchema.parse(req.body);
    const appointment = await appointmentService.bookAppointment(user.sub, parsed);
    res.status(201).json({ appointment });
  } catch (err) {
    next(err);
  }
}

export async function myAppointments(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 10, 50);
    const result = await appointmentService.listMyAppointments(user.sub, page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function detail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    const appointment = await appointmentService.getAppointmentById(id);
    res.json({ appointment });
  } catch (err) {
    next(err);
  }
}
