import { Router } from "express";
import * as clinicController from "../controllers/clinic.controller.ts";
import * as mapController from "../controllers/map.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.get("/", requireAuth, clinicController.list);
router.get("/map", requireAuth, mapController.listClinicsOnMap);
router.get("/:id", requireAuth, clinicController.detail);
router.get("/:id/doctors", requireAuth, clinicController.doctors);
router.get("/:id/media", requireAuth, clinicController.clinicMedia);

export default router;
