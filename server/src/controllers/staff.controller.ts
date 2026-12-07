import { db } from "../prisma/db.ts";
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as queueEngine from "../services/queue-engine.service.ts";
import * as notificationService from "../services/notification.service.ts";
import PDFDocument from "pdfkit";
import { createTokenizedAppointment, reissueTokenizedAppointment, dhakaDateKey } from "../services/appointment-token.service.ts";

const querySchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  shift: z.enum(["MORNING", "NIGHT"]).optional(),
});

const actionBodySchema = z.object({
  appointmentId: z.number().int().positive().optional(),
  tokenNumber: z.number().int().positive().optional(),
});

const walkInSchema = z.object({
  doctorId: z.number().int().positive(),
  patientName: z.string().min(2),
  patientPhone: z.string().optional(),
  shift: z.enum(["MORNING", "NIGHT"]).default("MORNING"),
});

const delaySchema = z.object({
  appointmentId: z.number().int().positive(),
  delayMinutes: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  reason: z.string().optional(),
});

const callSpecificSchema = z.object({
  doctorId: z.number().int().positive(),
  tokenNumber: z.number().int().positive(),
  shift: z.enum(["MORNING", "NIGHT"]).default("MORNING"),
});


function todayKey() {
  return dhakaDateKey(new Date());
}

/** Return the doctorId(s) the current staff user is assigned to. */
async function assignmentDoctorIds(userId: number): Promise<number[]> {
  const rows = await db.orm.public.StaffAssignment.where({ userId }).all();
  return rows.map((r: any) => r.doctorId).filter((x: any) => typeof x === "number");
}

async function assertCanManage(userId: number, doctorId: number) {
  const ids = await assignmentDoctorIds(userId);
  if (!ids.includes(doctorId)) {
    throw Object.assign(new Error("Not assigned to this doctor"), { status: 403 });
  }
}

export async function myAssignments(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).user.sub;
    const rows = await db.orm.public.StaffAssignment.where({ userId }).all();
    const doctors = await db.orm.public.Doctor.all();
    const clinics = await db.orm.public.Clinic.all();
    res.json({
      assignments: rows.map((r: any) => ({
        doctorId: r.doctorId,
        clinicId: r.clinicId,
        doctorName: doctors.find((d) => d.id === r.doctorId)?.name ?? null,
        clinicName: clinics.find((c) => c.id === r.clinicId)?.name ?? null,
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function getQueue(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const dateKey = parsed.date ?? todayKey();
    const shift = parsed.shift ?? "MORNING";
    const [data, doctor] = await Promise.all([
      queueEngine.getQueue(parsed.doctorId, dateKey, shift),
      db.orm.public.Doctor.where({ id: parsed.doctorId }).first(),
    ]);
    const clinic = doctor ? await db.orm.public.Clinic.where({ id: doctor.clinicId }).first() : null;
    res.json({ ...data, doctorName: doctor?.name ?? "", clinicName: clinic?.name ?? "" });
  } catch (err) { next(err); }
}

export async function callNext(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const dateKey = parsed.date ?? todayKey();
    const shift = parsed.shift ?? "MORNING";
    const data = await queueEngine.callNext(parsed.doctorId, dateKey, shift);
    res.json(data);
  } catch (err) { next(err); }
}
export async function completeOnly(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const body = actionBodySchema.parse(req.body ?? {});
    const dateKey = parsed.date ?? todayKey();
    let shift = parsed.shift;
    if (!shift && body.appointmentId) {
      const appointment = await db.orm.public.Appointment.where({ id: body.appointmentId }).first();
      if (!appointment || appointment.doctorId !== parsed.doctorId) {
        res.status(404).json({ error: "Appointment not found" }); return;
      }
      shift = ((appointment as any).shift ?? "MORNING") as "MORNING" | "NIGHT";
    }
    const data = await queueEngine.completeAndAdvance(parsed.doctorId, dateKey, shift ?? "MORNING", body.appointmentId);
    res.json(data);
  } catch (err) { next(err); }
}
export async function start(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const body = actionBodySchema.parse(req.body ?? {});
    const result = await queueEngine.startConsultation(parsed.doctorId, parsed.date ?? todayKey(), parsed.shift ?? "MORNING", body.appointmentId);
    res.json(result);
  } catch (err) { next(err); }
}

export async function getQueueV2(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const data = await queueEngine.getQueue(parsed.doctorId, parsed.date ?? todayKey(), parsed.shift ?? "MORNING");
    const doctor = await db.orm.public.Doctor.where({ id: parsed.doctorId }).first();
    const clinic = doctor ? await db.orm.public.Clinic.where({ id: doctor.clinicId }).first() : null;
    res.json({ ...data, doctorName: doctor?.name ?? "", clinicName: clinic?.name ?? "", specialization: doctor?.specialization ?? null, roomNumber: doctor?.roomNumber ?? null });
  } catch (err) { next(err); }
}
export async function addWalkIn(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = walkInSchema.parse(req.body);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const doctor = await db.orm.public.Doctor.where({ id: parsed.doctorId }).first();
    if (!doctor) {
      res.status(404).json({ error: "Doctor not found" });
      return;
    }

    const unique = Date.now();
    const patient = await db.orm.public.User.create({
      email: `walkin_${unique}@waitwise.local`,
      username: `walkin_${unique}`,
      passwordHash: "walk-in-no-login",
      name: parsed.patientName,
      phone: parsed.patientPhone ?? null,
      role: "PATIENT",
    });

    const appointmentDate = new Date(Date.now() + 5 * 60 * 1000);
    const created = await createTokenizedAppointment({
      patientId: patient.id,
      doctorId: parsed.doctorId,
      clinicId: doctor.clinicId,
      appointmentDate,
      shift: parsed.shift,
      isWalkIn: true,
    });

    res.status(201).json({
      appointment: { id: created.id, tokenNumber: created.tokenNumber, shift: parsed.shift, patientName: parsed.patientName },
    });
  } catch (err) {
    next(err);
  }
}

export async function broadcast(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({
      doctorId: z.number().int().positive(),
      title: z.string().min(1).max(80),
      body: z.string().min(1).max(280),
    }).parse(req.body);

    await assertCanManage((req as any).user.sub, parsed.doctorId);

    const dateKey = todayKey();
    await notificationService.notifyDoctorQueue(parsed.doctorId, dateKey, {
      title: parsed.title,
      body: parsed.body,
      type: "DOCTOR_ARRIVED",
    });

    try {
      const { broadcastQueueUpdate } = await import("../socket/index.ts");
      broadcastQueueUpdate(parsed.doctorId, dateKey, { doctorId: parsed.doctorId });
    } catch {}

    res.json({ sent: true });
  } catch (err) {
    next(err);
  }
}

export async function reissueToken(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({
      doctorId: z.number().int().positive(),
      appointmentId: z.number().int().positive(),
    }).parse(req.body);
    await assertCanManage((req as any).user.sub, parsed.doctorId);

    const result = await reissueTokenizedAppointment(parsed.appointmentId, parsed.doctorId);
    const fresh = await db.orm.public.Appointment.where({ id: result.newAppointmentId }).first();
    if (fresh) {
      await notificationService.notifyUser({
        userId: fresh.patientId,
        appointmentId: fresh.id,
        title: "Your new token",
        body: `Your ${((fresh as any).shift ?? "MORNING")} token is #${result.newTokenNumber}.`,
        type: "TOKEN_REISSUED",
      });
    }
    const freshDateKey = fresh
      ? dhakaDateKey(new Date((fresh.appointmentDate as any).epochMilliseconds))
      : todayKey();
    await notificationService.notifyDoctorQueue(parsed.doctorId, freshDateKey, {
      title: "Queue updated",
      body: "A token was re-issued. Please check the updated queue.",
      type: "QUEUE_UPDATED",
    });
    try {
      const { broadcastQueueUpdate } = await import("../socket/index.ts");
      broadcastQueueUpdate(parsed.doctorId, freshDateKey, { doctorId: parsed.doctorId });
    } catch { /* socket may not be initialized in tests */ }
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function pauseDoctor(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({ doctorId: z.number().int().positive(), shift: z.enum(["MORNING", "NIGHT"]).default("MORNING") }).parse(req.body);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const data = await queueEngine.setPaused(parsed.doctorId, todayKey(), parsed.shift, true);
    res.json({ ...data, paused: true });
  } catch (err) { next(err); }
}
export async function resumeDoctor(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({ doctorId: z.number().int().positive(), shift: z.enum(["MORNING", "NIGHT"]).default("MORNING") }).parse(req.body);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const data = await queueEngine.setPaused(parsed.doctorId, todayKey(), parsed.shift, false);
    res.json({ ...data, paused: false });
  } catch (err) { next(err); }
}
export async function getPauseStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const data = await queueEngine.getPauseStatus(parsed.doctorId, parsed.date ?? todayKey(), parsed.shift ?? "MORNING");
    res.json(data);
  } catch (err) { next(err); }
}
export async function reportDelay(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = delaySchema.parse(req.body);
    const appointment = await db.orm.public.Appointment.where({ id: parsed.appointmentId }).first();
    if (!appointment) { res.status(404).json({ error: "Appointment not found" }); return; }
    await assertCanManage(user.sub, appointment.doctorId);
    if (["CANCELLED", "COMPLETED", "NO_SHOW"].includes(appointment.status)) {
      res.status(400).json({ error: "Delay can only be reported for an active appointment." }); return;
    }
    const shift = ((appointment as any).shift ?? "MORNING") as "MORNING" | "NIGHT";
    const dateKey = dhakaDateKey(new Date((appointment.appointmentDate as any).epochMilliseconds));
    if (dateKey !== todayKey()) { res.status(400).json({ error: "Delay can only be reported for today's queue." }); return; }
    const data = await queueEngine.reportDelay(appointment.doctorId, dateKey, shift, user.sub, parsed.delayMinutes as 15 | 30 | 60, parsed.reason);
    res.json({ ok: true, delayMinutes: parsed.delayMinutes, queue: data });
  } catch (err) { next(err); }
}
export async function callSpecific(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = callSpecificSchema.parse(req.body);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const data = await queueEngine.callSpecific(parsed.doctorId, todayKey(), parsed.shift, parsed.tokenNumber);
    res.json(data);
  } catch (err) { next(err); }
}

export async function skip(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const body = actionBodySchema.parse(req.body ?? {});
    if (!body.appointmentId) { res.status(400).json({ error: "appointmentId required" }); return; }
    const appointment = await db.orm.public.Appointment.where({ id: body.appointmentId }).first();
    if (!appointment || appointment.doctorId !== parsed.doctorId) { res.status(404).json({ error: "Appointment not found" }); return; }
    const shift = (parsed.shift ?? (appointment as any).shift ?? "MORNING") as "MORNING" | "NIGHT";
    const dateKey = parsed.date ?? todayKey();
    const result = await queueEngine.skipAppointment(parsed.doctorId, dateKey, shift, body.appointmentId);
    await notificationService.notifyUser({ userId: appointment.patientId, appointmentId: appointment.id, title: "You were marked no-show", body: `Token #${appointment.tokenNumber} was skipped. Please ask staff to reissue your token when you arrive.`, type: "TOKEN_REISSUED" });
    res.json(result);
  } catch (err) { next(err); }
}
export async function downloadReport(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = Number(req.query.doctorId);

    // SECURITY FIX: Ensure the staff member is actually assigned to this doctor
    await assertCanManage((req as any).user.sub, doctorId);

    const doctor = await db.orm.public.Doctor.where({ id: doctorId }).first();
    if (!doctor) {
      res.status(404).json({ error: "Doctor not found" });
      return;
    }

    const all = await db.orm.public.Appointment.where({ doctorId }).all();
    const reportDateKey = todayKey();
    const todays = all.filter((a) =>
      dhakaDateKey(new Date((a.appointmentDate as any).epochMilliseconds)) === reportDateKey
    );

    const completed = todays.filter(a => a.status === "COMPLETED").length;
    const noShow = todays.filter(a => a.status === "NO_SHOW").length;

    const doc = new PDFDocument();
    
    // FIX: Sanitize the filename so it doesn't break the HTTP header
    const safeName = (doctor.name || `doctor-${doctorId}`).replace(/[^a-z0-9]/gi, '_').toLowerCase();
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="WaitWise-Report-${safeName}.pdf"`);

    doc.pipe(res);
    
    doc.fontSize(20).text("WaitWise Daily Report", { align: "center" });
    doc.moveDown();
    doc.fontSize(12).text(`Doctor: ${doctor.name}`);
    doc.text(`Date: ${reportDateKey} (Asia/Dhaka)`);
    doc.moveDown();
    doc.text(`Total Appointments: ${todays.length}`);
    doc.text(`Completed: ${completed}`);
    doc.text(`No-Shows: ${noShow}`);
    doc.moveDown();
    
    doc.fontSize(14).text("Patient List:");
    doc.moveDown();
    
    todays.forEach(a => {
      doc.fontSize(10).text(`${((a as any).shift ?? "MORNING")} · Token #${a.tokenNumber} - Status: ${a.status}`);
    });

    doc.end();
  } catch (err) {
    next(err);
  }
}
