import { Router } from "express";
import * as appointmentController from "../controllers/appointment.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.post("/", requireAuth, appointmentController.book);
router.get("/my", requireAuth, appointmentController.myAppointments);
router.get("/availability", requireAuth, appointmentController.availability);
router.get("/:id", requireAuth, appointmentController.detail);
router.post("/:id/cancel", requireAuth, appointmentController.cancel);

export default router;
