import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as predictionService from "../services/prediction.service.ts";

const querySchema = z.object({
  doctorId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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
      parsed.date
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}
