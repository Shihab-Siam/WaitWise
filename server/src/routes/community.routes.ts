import { Router } from "express";
import * as communityController from "../controllers/community.controller.ts";
import { requireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.get("/posts", requireAuth, communityController.listPosts);
router.post("/posts", requireAuth, communityController.createPost);
router.get("/posts/:id", requireAuth, communityController.getPost);
router.post("/posts/:id/comments", requireAuth, communityController.addComment);
router.post("/posts/:id/rate", requireAuth, communityController.rate);
router.post("/reactions", requireAuth, communityController.react);

export default router;
