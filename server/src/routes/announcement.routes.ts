import { Router } from "express";
import * as announcementController from "../controllers/announcement.controller.ts";
import { requireAuth, requireRole } from "../middleware/auth.middleware.ts";

const router = Router();

router.get("/", requireAuth, announcementController.list);
router.post(
  "/",
  requireAuth,
  requireRole("STAFF", "ADMIN"),
  announcementController.create
);
router.delete(
  "/:id",
  requireAuth,
  requireRole("STAFF", "ADMIN"),
  announcementController.remove
);

export default router;
