import { Router } from "express";
import * as aiController from "../controllers/ai.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.post("/ask", requireAuth, aiController.ask);

export default router;
