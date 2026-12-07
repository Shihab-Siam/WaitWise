import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { db } from "../prisma/db.ts";
import {
  askAssistant,
  type AssistantHistoryMessage,
} from "../services/ai.service.ts";
import { getQueue } from "../services/queue-engine.service.ts";
import { dhakaDateKey } from "../services/appointment-token.service.ts";

const askSchema = z.object({
  appointmentId: z.number().int().min(0),
  question: z.string().min(1).max(500),
  distanceKm: z.number().optional(),
  driveMinutes: z.number().min(0).max(1440).optional(),
  walkMinutes: z.number().min(0).max(1440).optional(),
  imageBase64: z.string().nullable().optional(),
  imageMimeType: z.string().nullable().optional(),
  language: z.enum(["en", "bn"]).default("en"),
  history: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().min(1).max(2000),
    })
  ).max(10).optional().default([]),
}).superRefine((data, ctx) => {
  if (!!data.imageBase64 !== !!data.imageMimeType) {
    ctx.addIssue({
      code: "custom",
      message: "Image data and image MIME type must be provided together.",
      path: ["imageBase64"],
    });
  }
});

export async function ask(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const user = (req as any).user;
    const parsed = askSchema.parse(req.body);

    const patient = await db.orm.public.User.where({
      id: user.sub,
    }).first();

    if (!patient) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    let doctorName = "Unknown Doctor";
    let specialization = "General";
    let clinicName = "Unknown Clinic";
    let clinicAddress = "Unknown Address";
    let peopleAhead = 0;
    let waitMins = 0;

    let appointmentIsFuture = false;
    let appointmentMinutesUntil = 0;
    let appointmentTimeLabel: string | null = null;

    if (parsed.appointmentId > 0) {
      const appt = await db.orm.public.Appointment.where({
        id: parsed.appointmentId,
      }).first();

      if (!appt) {
        res.status(404).json({ error: "Appointment not found" });
        return;
      }

      if (appt.patientId !== user.sub) {
        res.status(403).json({ error: "Not your appointment" });
        return;
      }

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

      const appointmentValue = appt.appointmentDate as any;

      const appointmentTimestamp =
        typeof appointmentValue?.epochMilliseconds === "number"
          ? appointmentValue.epochMilliseconds
          : new Date(appointmentValue).getTime();

      if (!Number.isFinite(appointmentTimestamp)) {
        throw new Error("Invalid appointment date");
      }

      const now = Date.now();

      appointmentIsFuture =
        appointmentTimestamp > now && appt.status === "BOOKED";

      if (appointmentIsFuture) {
        appointmentMinutesUntil = Math.ceil(
          (appointmentTimestamp - now) / 60000
        );

        appointmentTimeLabel = new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Dhaka",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }).format(new Date(appointmentTimestamp));
      } else {
        const dateKey = dhakaDateKey(
          new Date(appointmentTimestamp)
        );

        const shift = ((appt as any).shift ?? "MORNING") as
          | "MORNING"
          | "NIGHT";

        const queue = await getQueue(
          appt.doctorId,
          dateKey,
          shift
        );

        const live = queue.tokens.find(
          (token) => token.appointmentId === appt.id
        );

        peopleAhead = Math.max(0, (live?.position ?? 1) - 1);
        waitMins = live?.estimatedWaitMinutes ?? 0;
      }
    }

    const history: AssistantHistoryMessage[] = parsed.history;

    console.log("[AI REQUEST]", {
      appointmentId: parsed.appointmentId,
      appointmentIsFuture,
      historyMessages: history.length,
      hasImage: !!parsed.imageBase64,
    });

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
        currentTime: new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Dhaka",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }).format(new Date()),
        appointmentIsFuture,
        appointmentMinutesUntil,
        appointmentTimeLabel,
      },
      parsed.imageBase64 ?? undefined,
      parsed.imageMimeType ?? undefined,
      parsed.language,
      history
    );

    res.json({ answer: response });
  } catch (err) {
    next(err);
  }
}
