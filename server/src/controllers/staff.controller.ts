import { db } from "../prisma/db.ts";
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as staffService from "../services/staff.service.ts";
import * as queueService from "../services/queue.service.ts";
import * as staffQueueV2 from "../services/staff-queue-v2.service.ts";
import * as notificationService from "../services/notification.service.ts";
import PDFDocument from "pdfkit";

const querySchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const actionBodySchema = z.object({
  appointmentId: z.number().int().positive().optional(),
  tokenNumber: z.number().int().positive().optional(),
});

const walkInSchema = z.object({
  doctorId: z.number().int().positive(),
  patientName: z.string().min(2),
  patientPhone: z.string().optional(),
});

const delaySchema = z.object({
  appointmentId: z.number().int().positive(),
  delayMinutes: z.number().int().positive(),
  reason: z.string().optional(),
});

const callSpecificSchema = z.object({
  doctorId: z.number().int().positive(),
  tokenNumber: z.number().int().positive(),
});

const pausedDoctors = new Set<number>();

function todayKey() {
  return new Date().toISOString().slice(0, 10);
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
    const data = await staffService.getStaffQueue(parsed.doctorId, dateKey);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function callNext(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const dateKey = parsed.date ?? todayKey();

    const todayLocal = new Date();
    todayLocal.setHours(0, 0, 0, 0);
    const todayMs = todayLocal.getTime();

    const all = await db.orm.public.Appointment
      .where({ doctorId: parsed.doctorId })
      .all();

    const todays = all
      .filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime() === todayMs && a.status !== "CANCELLED";
      })
      .sort((a, b) => a.tokenNumber - b.tokenNumber);

    // Complete whoever is IN_PROGRESS
    const current = todays.find((a) => a.status === "IN_PROGRESS");
    if (current) {
      await db.orm.public.Appointment
        .where({ id: current.id })
        .update({ status: "COMPLETED" });
    }

    // Promote the next BOOKED / CHECKED_IN / WAITING
    const nextUp = todays.find(
      (a) =>
        a.id !== current?.id &&
        ["BOOKED", "CHECKED_IN", "WAITING"].includes(a.status)
    );

    if (nextUp) {
      await db.orm.public.Appointment
        .where({ id: nextUp.id })
        .update({ status: "IN_PROGRESS" });

      await notificationService.notifyUser({
        userId: nextUp.patientId,
        appointmentId: nextUp.id,
        title: "It's your turn",
        body: `Token #${nextUp.tokenNumber} — please come to the doctor's room within 5 minutes.`,
        type: "YOUR_TURN",
      });
    }

    const full = await staffService.getStaffQueue(parsed.doctorId, dateKey);
    res.json(full);
  } catch (err) {
    next(err);
  }
}

export async function completeOnly(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const body = actionBodySchema.parse(req.body ?? {});
    const dateKey = parsed.date ?? todayKey();

    const result = await staffService.completeOnly(
      parsed.doctorId,
      dateKey,
      body.appointmentId
    );

    // Find next waiting, excluding the one just completed
    const todayLocal = new Date();
    todayLocal.setHours(0, 0, 0, 0);
    const todayMs = todayLocal.getTime();

    const all = await db.orm.public.Appointment
      .where({ doctorId: parsed.doctorId })
      .all();

    const waiting = all
      .filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime() === todayMs;
      })
      .filter((a) => a.id !== body.appointmentId)
      .filter((a) => ["BOOKED", "CHECKED_IN", "WAITING"].includes(a.status))
      .sort((a, b) => a.tokenNumber - b.tokenNumber);

    if (waiting[0]) {
      await notificationService.notifyUser({
        userId: waiting[0].patientId,
        appointmentId: waiting[0].id,
        title: "You're next",
        body: `Token #${waiting[0].tokenNumber} — please be ready, the doctor will call you in about 5 minutes.`,
        type: "YOUR_TURN",
      });
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function start(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const dateKey = parsed.date ?? todayKey();
    const result = await staffService.startService(parsed.doctorId, dateKey);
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
    await assertCanManage((req as any).user.sub, doctorId);
    const data = await staffQueueV2.getStaffQueueV2(doctorId);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

export async function addWalkIn(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = walkInSchema.parse(req.body);
    await assertCanManage((req as any).user.sub, parsed.doctorId);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayMs = today.getTime();

    const all = await db.orm.public.Appointment
      .where({ doctorId: parsed.doctorId })
      .all();

    const todays = all.filter((a) => {
      const ms = (a.appointmentDate as any).epochMilliseconds;
      const d = new Date(ms);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === todayMs;
    });

    const nextToken = todays.length + 1;

    const doctor = await db.orm.public.Doctor
      .where({ id: parsed.doctorId })
      .first();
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

    const apptMs = Date.now() + 5 * 60 * 1000;
    const currentMinute = new Date().getHours() * 60 + new Date().getMinutes();
    
    // Determine shift based on time of day (before 3PM = MORNING, after = NIGHT)
    const shift = currentMinute < 15 * 60 ? "MORNING" : "NIGHT"; 
    
    const appointment = await db.orm.public.Appointment.create({
      patientId: patient.id,
      doctorId: parsed.doctorId,
      clinicId: doctor.clinicId,
      appointmentDate: Temporal.Instant.fromEpochMilliseconds(apptMs),
      tokenNumber: nextToken,
      shift: shift, 
      status: "BOOKED",
      isWalkIn: true,
    } as any);

    res.status(201).json({
      appointment: {
        id: appointment.id,
        tokenNumber: appointment.tokenNumber,
        patientName: parsed.patientName,
      },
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

    const dateKey = new Date().toISOString().slice(0, 10);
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

    const old = await db.orm.public.Appointment.where({ id: parsed.appointmentId }).first();
    if (!old || old.doctorId !== parsed.doctorId) {
      res.status(404).json({ error: "Appointment not found" });
      return;
    }

    const allForDoctor = await db.orm.public.Appointment.where({ doctorId: parsed.doctorId }).all();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayMs = todayStart.getTime();

    const sameDay = allForDoctor.filter((a) => {
      const ms = (a.appointmentDate as any).epochMilliseconds;
      const d = new Date(ms);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === todayMs;
    });

    const maxToken = sameDay.reduce((m, a) => Math.max(m, a.tokenNumber), 0);
    const newToken = maxToken + 1;
    const apptMs = Date.now() + 30 * 60 * 1000 + Math.floor(Math.random() * 60000);

    await db.orm.public.Appointment
      .where({ id: old.id })
      .update({ status: "CANCELLED" });

    const fresh = await db.orm.public.Appointment.create({
      patientId: old.patientId,
      doctorId: old.doctorId,
      clinicId: old.clinicId,
      appointmentDate: Temporal.Instant.fromEpochMilliseconds(apptMs),
      tokenNumber: newToken,
      status: "BOOKED",
      shift: (old as any).shift ?? "MORNING",
      isWalkIn: false,
    } as any);

    await notificationService.notifyUser({
      userId: fresh.patientId,
      appointmentId: fresh.id,
      title: "Your new token",
      body: `Welcome back. Your new token is #${newToken}. You are now at the end of the queue.`,
      type: "TOKEN_REISSUED",
    });

    const dateKey = new Date().toISOString().slice(0, 10);
    await notificationService.notifyDoctorQueue(parsed.doctorId, dateKey, {
      title: "Queue updated",
      body: "A late patient was re-issued a new token. Your ETA may have changed.",
      type: "QUEUE_UPDATED",
    });

    try {
      const { broadcastQueueUpdate } = await import("../socket/index.ts");
      broadcastQueueUpdate(parsed.doctorId, dateKey, { doctorId: parsed.doctorId });
    } catch {}

    res.json({ newAppointmentId: fresh.id, newTokenNumber: newToken });
  } catch (err) {
    next(err);
  }
}

export async function pauseDoctor(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = Number(req.body.doctorId);
    if (!doctorId) {
      res.status(400).json({ error: "doctorId required" });
      return;
    }
    await assertCanManage((req as any).user.sub, doctorId);
    pausedDoctors.add(doctorId);
    await notificationService.notifyDoctorQueue(doctorId, todayKey(), {
      title: "Clinic Paused",
      body: "The doctor has temporarily stepped away. Queue times may be delayed.",
      type: "QUEUE_UPDATED",
    });

    res.json({ paused: true, doctorId });
  } catch (err) {
    next(err);
  }
}

export async function resumeDoctor(req: Request, res: Response, next: NextFunction) {
  try {
    const doctorId = Number(req.body.doctorId);
    if (!doctorId) {
      res.status(400).json({ error: "doctorId required" });
      return;
    }
    await assertCanManage((req as any).user.sub, doctorId);
    pausedDoctors.delete(doctorId);
    await notificationService.notifyDoctorQueue(doctorId, todayKey(), {
      title: "Clinic Resumed",
      body: "The doctor has returned. The queue is moving again.",
      type: "QUEUE_UPDATED",
    });

    res.json({ paused: false, doctorId });
  } catch (err) {
    next(err);
  }
}

export async function getPauseStatus(req: Request, res: Response, next: NextFunction) {
  const doctorId = Number(req.query.doctorId);
  res.json({ doctorId, paused: pausedDoctors.has(doctorId) });
}

export async function reportDelay(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = delaySchema.parse(req.body);

    const appt = await db.orm.public.Appointment
      .where({ id: parsed.appointmentId })
      .first();
    if (!appt) {
      res.status(404).json({ error: "Appointment not found" });
      return;
    }

    // Save the report
    await db.orm.public.DelayReport.create({
      appointmentId: parsed.appointmentId,
      reportedById: user.sub,
      delayMinutes: parsed.delayMinutes,
      reason: parsed.reason ?? null,
      status: "VERIFIED",
    });

    // Push the doctor's window forward so every remaining ETA shifts
    const doctor = await db.orm.public.Doctor
      .where({ id: appt.doctorId })
      .first();
    if (doctor) {
      const shift = ((appt as any).shift ?? "MORNING") as "MORNING" | "NIGHT";
      if (shift === "NIGHT") {
        await db.orm.public.Doctor
          .where({ id: doctor.id })
          .update({
            nightStartMinute: ((doctor as any).nightStartMinute ?? 1140) + parsed.delayMinutes,
          } as any);
      } else {
        await db.orm.public.Doctor
          .where({ id: doctor.id })
          .update({
            visitStartMinute: (doctor.visitStartMinute ?? 540) + parsed.delayMinutes,
          } as any);
      }
    }

    await notificationService.notifyDoctorQueue(appt.doctorId, todayKey(), {
      title: "Doctor Delayed",
      body: `The doctor is running ${parsed.delayMinutes} minutes late. Please check your updated ETA.`,
      type: "QUEUE_UPDATED",
    });

    res.status(201).json({ ok: true, delayMinutes: parsed.delayMinutes });
  } catch (err) {
    next(err);
  }
}

export async function callSpecific(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = callSpecificSchema.parse(req.body);
    await assertCanManage((req as any).user.sub, parsed.doctorId);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayMs = today.getTime();

    const all = await db.orm.public.Appointment
      .where({ doctorId: parsed.doctorId })
      .all();

    const allToday = all.filter((a) => {
      const ms = (a.appointmentDate as any).epochMilliseconds;
      const d = new Date(ms);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === todayMs;
    });

    const target = allToday.find((a) => a.tokenNumber === parsed.tokenNumber);
    if (!target) {
      res.status(404).json({ error: "Token not found for today" });
      return;
    }

    const current = allToday.find((a) => a.status === "IN_PROGRESS");
    if (current) {
      await db.orm.public.Appointment
        .where({ id: current.id })
        .update({ status: "COMPLETED" });
    }

    await db.orm.public.Appointment
      .where({ id: target.id })
      .update({ status: "IN_PROGRESS" });

    // Notify the specific patient that they are being called
    await notificationService.notifyUser({
      userId: target.patientId,
      appointmentId: target.id,
      title: "It's your turn",
      body: `Token #${target.tokenNumber} — please come to the doctor's room within 5 minutes.`,
      type: "YOUR_TURN",
    });

    res.json({ called: parsed.tokenNumber });
  } catch (err) {
    next(err);
  }
}

export async function skip(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = querySchema.parse(req.query);
    await assertCanManage((req as any).user.sub, parsed.doctorId);
    const body = actionBodySchema.parse(req.body ?? {});
    const dateKey = parsed.date ?? todayKey();

    const result = await staffService.skipCurrent(
      parsed.doctorId,
      dateKey,
      body.appointmentId
    );

    // Notify the skipped patient
    if (body.appointmentId) {
      const appt = await db.orm.public.Appointment
        .where({ id: body.appointmentId })
        .first();
      if (appt) {
        await notificationService.notifyUser({
          userId: appt.patientId,
          appointmentId: appt.id,
          title: "You were marked no-show",
          body: `Token #${appt.tokenNumber} was skipped. When you arrive, staff will re-issue your token so you can rejoin the queue.`,
          type: "TOKEN_REISSUED",
        });
      }
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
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
    const todays = all.filter((a) => {
      const d = new Date((a.appointmentDate as any).epochMilliseconds);
      const today = new Date();
      return d.toDateString() === today.toDateString();
    });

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
    doc.text(`Date: ${new Date().toDateString()}`);
    doc.moveDown();
    doc.text(`Total Appointments: ${todays.length}`);
    doc.text(`Completed: ${completed}`);
    doc.text(`No-Shows: ${noShow}`);
    doc.moveDown();
    
    doc.fontSize(14).text("Patient List:");
    doc.moveDown();
    
    todays.forEach(a => {
      doc.fontSize(10).text(`Token #${a.tokenNumber} - Status: ${a.status}`);
    });

    doc.end();
  } catch (err) {
    next(err);
  }
}
