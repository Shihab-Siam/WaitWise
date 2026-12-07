import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as predictionService from "../services/prediction.service.ts";

const querySchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  shift: z.enum(["MORNING", "NIGHT"]).default("MORNING"),
});

export async function getPrediction(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const parsed = querySchema.parse(req.query);
    const result = await predictionService.predictForDoctor(
      parsed.doctorId,
      parsed.date,
      parsed.shift
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getPredictionForAppointment(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid appointment ID" });
      return;
    }
    const user = (req as any).user;
    const result = await predictionService.predictForAppointment(id, {
      userId: user.sub,
      role: user.role,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
