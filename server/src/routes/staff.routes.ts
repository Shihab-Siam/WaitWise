import { Router } from "express";
import * as staffController from "../controllers/staff.controller.ts";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";

const router = Router();

router.use(requireAuth, requireRole("STAFF", "ADMIN"));

router.get("/queue", staffController.getQueue);
router.get("/queue-v2", staffController.getQueueV2);
router.post("/queue/call-next", staffController.callNext);
router.post("/queue/complete", staffController.completeOnly);
router.post("/queue/skip", staffController.skip);
router.post("/queue/start", staffController.start);

export default router;
