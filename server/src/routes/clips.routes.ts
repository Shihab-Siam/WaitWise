import { Router } from "express";
import { db } from "../prisma/db.ts";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";

const router = Router();

// GET all clips (Accessible to everyone)
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const clips = await db.orm.public.HealthClip.all();
    res.json({ data: clips });
  } catch (err) { next(err); }
});

// POST a new clip (Staff/Admin only)
router.post("/", requireAuth, requireRole("STAFF", "ADMIN"), async (req, res, next) => {
  try {
    const { title, description, videoUrl } = req.body;
    const clip = await db.orm.public.HealthClip.create({
      title, description, videoUrl, authorId: (req as any).user.sub
    });
    res.status(201).json({ clip });
  } catch (err) { next(err); }
});

export default router;
