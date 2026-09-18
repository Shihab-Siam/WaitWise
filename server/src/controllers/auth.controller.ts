import type { Request, Response, NextFunction } from "express";
import * as authService from "../services/auth.service.ts";
import { registerSchema, loginSchema, refreshSchema } from "../utils/validation.ts";

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = registerSchema.parse(req.body);
    const result = await authService.registerUser(parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await authService.loginUser(parsed);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = refreshSchema.parse(req.body);
    const result = await authService.refreshTokens(parsed.refreshToken);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const full = await authService.getCurrentUser(user.sub);
    res.json({ user: full });
  } catch (err) {
    next(err);
  }
}
