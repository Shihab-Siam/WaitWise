import { Router } from "express";
import { db } from "../prisma/db.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

// GET user's medical history
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const records = await db.orm.public.MedicalRecord
      .where({ userId: (req as any).user.sub })
      .all();
    res.json({ data: records });
  } catch (err) { next(err); }
});

// POST a new medical record (called after AI scans)
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { title, imageUrl, extractedText, doctorName } = req.body;
    const record = await db.orm.public.MedicalRecord.create({
      userId: (req as any).user.sub,
      title, imageUrl, extractedText, doctorName
    });
    res.status(201).json({ record });
  } catch (err) { next(err); }
});

export default router;
