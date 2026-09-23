import { Router } from "express";
import * as clinicController from "../controllers/clinic.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.get("/", requireAuth, clinicController.list);
router.get("/:id", requireAuth, clinicController.detail);
router.get("/:id/doctors", requireAuth, clinicController.doctors);

export default router;
