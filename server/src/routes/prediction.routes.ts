import { Router } from "express";
import * as predictionController from "../controllers/prediction.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.get("/", requireAuth, predictionController.getPrediction);
router.get("/appointment/:id", requireAuth, predictionController.getPredictionForAppointment);

export default router;
