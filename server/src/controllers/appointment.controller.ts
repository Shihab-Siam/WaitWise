import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as appointmentService from "../services/appointment.service.ts";

export const bookSchema = z.object({
  doctorId: z.number().int().positive(),
  clinicId: z.number().int().positive(),
  appointmentDate: z.string().datetime({ offset: true }),
  shift: z.enum(["MORNING", "NIGHT"]).default("MORNING"),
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

export async function myAppointmentsLive(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 20), 50);
    const result = await appointmentService.listMyAppointmentsWithLive(user.sub, page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export const myAppointments = myAppointmentsLive;


export async function availability(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = Number(req.query.doctorId);
    const date = String(req.query.date ?? "");
    const shift = String(req.query.shift ?? "MORNING");
    if (!Number.isSafeInteger(doctorId) || doctorId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !["MORNING", "NIGHT"].includes(shift)) {
      res.status(400).json({ error: "Invalid slot availability request." });
      return;
    }
    const result = await appointmentService.getSlotAvailability(doctorId, date, shift as "MORNING" | "NIGHT");
    res.json(result);
  } catch (err) { next(err); }
}

export async function detail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid appointment ID" });
      return;
    }
    const appointment = await appointmentService.getAppointmentById(id);
    const user = (req as any).user;
    if (user.role === "PATIENT" && appointment.patientId !== user.sub) {
      res.status(403).json({ error: "Not your appointment" });
      return;
    }
    res.json({ appointment });
  } catch (err) {
    next(err);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid appointment ID" });
      return;
    }
    const user = (req as any).user;
    const result = await appointmentService.cancelAppointment(user.sub, id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
