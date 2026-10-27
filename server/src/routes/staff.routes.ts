import { Router } from "express";
import * as staffController from "../controllers/staff.controller.ts";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";

const router = Router();

router.use(requireAuth, requireRole("STAFF", "ADMIN"));

router.get("/me/assignments", staffController.myAssignments);
router.get("/report", staffController.downloadReport);
router.get("/queue", staffController.getQueue);
router.get("/queue-v2", staffController.getQueueV2);
router.post("/queue/call-next", staffController.callNext);
router.post("/queue/complete", staffController.completeOnly);
router.post("/queue/skip", staffController.skip);
router.post("/queue/start", staffController.start);
router.post("/walk-in", staffController.addWalkIn);
router.post("/pause", staffController.pauseDoctor);
router.post("/resume", staffController.resumeDoctor);
router.get("/pause-status", staffController.getPauseStatus);
router.post("/report-delay", staffController.reportDelay);
router.post("/call-specific", staffController.callSpecific);
router.post("/broadcast", staffController.broadcast);
router.post("/reissue-token", staffController.reissueToken);

export default router;
