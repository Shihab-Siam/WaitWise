import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as appointmentService from "../services/appointment.service.ts";
import { computeLiveStatus } from "../services/live-status.service.ts";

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
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    const result = await appointmentService.listMyAppointmentsWithLive(user.sub, page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const id = Number(req.params.id);

    const { db } = await import("../prisma/db.ts");
    const appointment = await db.orm.public.Appointment.where({ id }).first();

    if (!appointment) {
      return res.status(404).json({ error: "Appointment not found" });
    }
    if (appointment.patientId !== user.sub) {
      return res.status(403).json({ error: "Not your appointment" });
    }
    if (["CANCELLED", "COMPLETED"].includes(appointment.status)) {
      return res.status(400).json({ error: "Cannot cancel this appointment" });
    }

    // Check if already serving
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
        return res.status(400).json({ error: "Cannot cancel — service already started" });
      }
    }

    await db.orm.public.Appointment.where({ id }).update({ status: "CANCELLED" });

    res.json({ success: true });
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
