import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as appointmentService from "../services/appointment.service.ts";
import { db } from "../prisma/db.ts";
import { computeLiveStatus } from "../services/live-status.service.ts";

export const bookSchema = z.object({
  doctorId: z.number().int().positive(),
  clinicId: z.number().int().positive(),
  appointmentDate: z.string().min(1),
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
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    const result = await appointmentService.listMyAppointmentsWithLive(user.sub, page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// Keep old name for backwards compatibility
export const myAppointments = myAppointmentsLive;

export async function detail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    const appointment = await appointmentService.getAppointmentById(id);
    res.json({ appointment });
  } catch (err) {
    next(err);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const id = Number(req.params.id);

    const appointment = await db.orm.public.Appointment.where({ id }).first();

    if (!appointment) {
      res.status(404).json({ error: "Appointment not found" });
      return;
    }
    if (appointment.patientId !== user.sub) {
      res.status(403).json({ error: "Not your appointment" });
      return;
    }
    if (["CANCELLED", "COMPLETED"].includes(appointment.status)) {
      res.status(400).json({ error: "Cannot cancel this appointment" });
      return;
    }

    const doctors = await db.orm.public.Doctor.all();
    const doctor = doctors.find((d) => d.id === appointment.doctorId);

    if (doctor) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayMs = today.getTime();

      const allToday = await db.orm.public.Appointment.all();
      const todayAppts = allToday.filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime() === todayMs;
      });

      const status = computeLiveStatus(
        appointment.id,
        appointment.doctorId,
        doctor.visitStartMinute ?? 540,
        todayAppts
      );

      if (status.liveStatus === "SERVING" || status.liveStatus === "COMPLETED") {
        res.status(400).json({ error: "Cannot cancel — service already started" });
        return;
      }
    }

    await db.orm.public.Appointment.where({ id }).update({ status: "CANCELLED" });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
