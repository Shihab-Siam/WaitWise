import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { db } from "../prisma/db.ts";
import { askAssistant } from "../services/ai.service.ts";
import { computeLiveStatus } from "../services/live-status.service.ts";

const askSchema = z.object({
  // FIXED: Changed to .min(0) to allow appointmentId: 0 for the scanner
  appointmentId: z.number().int().min(0),
  question: z.string().min(2).max(500),
  distanceKm: z.number().optional(),
  driveMinutes: z.number().optional(),
  walkMinutes: z.number().optional(),
  imageBase64: z.string().optional(),
  imageMimeType: z.string().optional(),
  language: z.enum(["en", "bn"]).default("en"),
});

export async function ask(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = askSchema.parse(req.body);

    // Get patient
    const patient = await db.orm.public.User.where({ id: user.sub }).first();
    if (!patient) { res.status(404).json({ error: "User not found" }); return; }

    let doctorName = "Unknown Doctor";
    let specialization = "General";
    let clinicName = "Unknown Clinic";
    let clinicAddress = "Unknown Address";
    let peopleAhead = 0;
    let waitMins = 0;

    // FIXED: Only run appointment logic if a specific appointment ID is provided
    if (parsed.appointmentId > 0) {
      const appt = await db.orm.public.Appointment.where({ id: parsed.appointmentId }).first();
      if (!appt) { res.status(404).json({ error: "Appointment not found" }); return; }
      if (appt.patientId !== user.sub) { res.status(403).json({ error: "Not your appointment" }); return; }

      const [doctor, clinic] = await Promise.all([
        db.orm.public.Doctor.where({ id: appt.doctorId }).first(),
        db.orm.public.Clinic.where({ id: appt.clinicId }).first(),
      ]);

      if (doctor) {
        doctorName = doctor.name;
        specialization = doctor.specialization || "General";
      }
      if (clinic) {
        clinicName = clinic.name;
        clinicAddress = clinic.address;
      }

      // Compute queue context
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayMs = today.getTime();
      const all = await db.orm.public.Appointment.all();
      const todayAppts = all.filter((a) => {
        const ms = (a.appointmentDate as any).epochMilliseconds;
        const d = new Date(ms);
        d.setHours(0, 0, 0, 0);
        return d.getTime() === todayMs;
      });

      const live = computeLiveStatus(appt.id, appt.doctorId, doctor?.visitStartMinute ?? 540, todayAppts);
      peopleAhead = live.position - 1;
      waitMins = live.delaySeconds ? Math.round(live.delaySeconds / 60) : 0;
    }

    try {
      const response = await askAssistant(
        parsed.question,
        {
          patientName: patient.name,
          doctorName,
          specialization,
          clinicName,
          clinicAddress,
          distanceKm: parsed.distanceKm ?? null,
          driveMinutes: parsed.driveMinutes ?? null,
          walkMinutes: parsed.walkMinutes ?? null,
          peopleAhead,
          predictedMinutes: waitMins,
          confidence: 0.2,
          currentTime: new Date().toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }),
        },
        parsed.imageBase64,
        parsed.imageMimeType,
        parsed.language
      );

      res.json({ answer: response });
    } catch (aiErr: any) {
      console.log("[AI] Gemini failed, using fallback:", aiErr.message);
      
      // If it's a prescription scan (0), give a specific fallback
      if (parsed.appointmentId === 0) {
        const fallback = parsed.language === "bn" 
          ? "দুঃখিত, আমি এই মুহূর্তে প্রেসক্রিপশনটি পড়তে পারছি না। অনুগ্রহ করে আবার চেষ্টা করুন।" 
          : "I'm having trouble reading the prescription right now. Please try again.";
        res.json({ answer: fallback });
        return;
      }

      // Normal queue fallback
      let fallbackText = `You are currently ${peopleAhead} places ahead of the queue, with an estimated wait of ${waitMins} minutes. `;
      if (parsed.driveMinutes) {
        fallbackText += `Your drive takes ${parsed.driveMinutes} minutes. `;
        fallbackText += (parsed.driveMinutes + 10 < waitMins) ? "You have plenty of time." : "You should leave soon.";
      }
      res.json({ answer: fallbackText });
    }
  } catch (err) {
    next(err);
  }
}
