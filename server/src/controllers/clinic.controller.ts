import { db } from "../prisma/db.ts";
import type { Request, Response, NextFunction } from "express";
import * as clinicService from "../services/clinic.service.ts";

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 10, 50);
    const result = await clinicService.listClinics(page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function detail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    const clinic = await clinicService.getClinicById(id);
    res.json({ clinic });
  } catch (err) {
    next(err);
  }
}

export async function doctors(req: Request, res: Response, next: NextFunction) {
  try {
    const clinicId = Number(req.params.id);
    const items = await clinicService.listDoctorsByClinic(clinicId);
    res.json({ data: items });
  } catch (err) {
    next(err);
  }
}

export async function allDoctors(_req: Request, res: Response, next: NextFunction) {
  try {
    const items = await clinicService.listAllDoctors();
    res.json({ data: items });
  } catch (err) {
    next(err);
  }
}

import * as mediaService from "../services/media.service.ts";

export async function clinicMedia(req: Request, res: Response, next: NextFunction) {
  try {
    const clinicId = Number(req.params.id);
    const items = await db.orm.public.Media.where({ clinicId }).all();
    res.json({ data: items });
  } catch (err) {
    next(err);
  }
}
