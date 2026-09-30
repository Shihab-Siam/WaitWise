import { Router } from "express";
import * as queueController from "../controllers/queue.controller.ts";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";

const router = Router();

router.post("/check-in", requireAuth, queueController.checkIn);
router.get("/status", requireAuth, queueController.status);
router.get("/doctor/:doctorId/today", requireAuth, queueController.doctorQueue);
router.post(
  "/advance",
  requireAuth,
  requireRole("STAFF", "ADMIN"),
  queueController.advance
);

export default router;
