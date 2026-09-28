import { Router } from "express";
import * as searchController from "../controllers/search.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.get("/clinics", requireAuth, searchController.searchClinics);
router.get("/doctors", requireAuth, searchController.searchDoctors);
router.get("/specializations", requireAuth, searchController.listSpecializations);

export default router;
