import { Router } from "express";
import { db } from "../prisma/db.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.put("/", requireAuth, async (req, res, next) => {
  try {
    const { name, gender, dateOfBirth, bloodGroup, height, weight } = req.body;

    const parsedDateOfBirth =
      dateOfBirth === null || dateOfBirth === undefined || dateOfBirth === ""
        ? null
        : Temporal.Instant.from(new Date(dateOfBirth).toISOString());

    const updated = await db.orm.public.User.where({
      id: (req as any).user.sub,
    }).update({
      name,
      gender,
      dateOfBirth: parsedDateOfBirth,
      bloodGroup,
      height,
      weight,
    });

    res.json({ user: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
