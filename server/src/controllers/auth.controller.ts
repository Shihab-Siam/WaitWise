import type { Request, Response, NextFunction } from "express";
import * as authService from "../services/auth.service.ts";
import * as verificationService from "../services/verification.service.ts";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  checkUsernameSchema,
  otpRequestSchema,
  otpConfirmSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../utils/validation.ts";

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

export async function forgotPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = forgotPasswordSchema.parse(req.body);
    await verificationService.requestPasswordReset(parsed.email);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = resetPasswordSchema.parse(req.body);
    await verificationService.confirmPasswordReset(
      parsed.email,
      parsed.code,
      parsed.newPassword
    );
    res.json({ ok: true });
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

export async function checkUsername(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = checkUsernameSchema.parse(req.query);
    const result = await authService.checkUsernameAvailable(parsed.u);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function requestOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = otpRequestSchema.parse(req.body);
    const record = await authService.findUserById(user.sub);
    if (!record) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const result =
      parsed.channel === "EMAIL"
        ? await verificationService.requestEmailOtp(record)
        : await verificationService.requestPhoneOtp(record);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function confirmOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const parsed = otpConfirmSchema.parse(req.body);
    const result = await verificationService.confirmOtp(
      user.sub,
      parsed.channel,
      parsed.code
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}
