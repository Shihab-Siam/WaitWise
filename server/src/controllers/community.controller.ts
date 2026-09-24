import type { Request, Response, NextFunction } from "express";
import { z } from "zod";
import * as communityService from "../services/community.service.ts";

const createPostSchema = z.object({
  content: z.string().min(1).max(2000),
});

const addCommentSchema = z.object({
  content: z.string().min(1).max(500),
});

const reactionSchema = z.object({
  postId: z.number().int().positive().optional(),
  commentId: z.number().int().positive().optional(),
  type: z.enum(["LIKE", "DISLIKE"]),
});

const ratingSchema = z.object({
  score: z.number().int().min(1).max(5),
});

export async function createPost(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = createPostSchema.parse(req.body);
    const post = await communityService.createPost(user.sub, parsed.content);
    res.status(201).json({ post });
  } catch (err) {
    next(err);
  }
}

export async function listPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    const result = await communityService.listPosts(page, limit);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function getPost(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    const post = await communityService.getPost(id);
    res.json({ post });
  } catch (err) {
    next(err);
  }
}

export async function addComment(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const postId = Number(req.params.id);
    const parsed = addCommentSchema.parse(req.body);
    const comment = await communityService.addComment(user.sub, postId, parsed.content);
    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
}

export async function react(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = reactionSchema.parse(req.body);
    const counts = await communityService.toggleReaction(user.sub, parsed);
    res.json(counts);
  } catch (err) {
    next(err);
  }
}

export async function rate(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const postId = Number(req.params.id);
    const parsed = ratingSchema.parse(req.body);
    const stats = await communityService.ratePost(user.sub, postId, parsed.score);
    res.json(stats);
  } catch (err) {
    next(err);
  }
}
