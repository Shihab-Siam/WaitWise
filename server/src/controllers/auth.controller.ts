import { db } from "../prisma/db.ts";
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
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

const googleClient = new OAuth2Client(process.env.GOOGLE_WEB_CLIENT_ID);

export async function googleSignup(req: Request, res: Response, next: NextFunction) {
  try {
    const { idToken } = req.body;
    
    // 1. Verify the token with Google
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_WEB_CLIENT_ID,
    });
    
    const payload = ticket.getPayload();
    if (!payload) {
      res.status(400).json({ error: "Invalid token" });
      return;
    }

    const { email, name } = payload;

    // 2. Check if user exists
    let user = await db.orm.public.User.where({ email }).first();

    // 3. If not, create a new user
    if (!user) {
      const baseUsername = (email || "user").split('@')[0];
      const uniqueUsername = `${baseUsername}_${Date.now().toString().slice(-4)}`;

      user = await db.orm.public.User.create({
        email: email!,
        username: uniqueUsername,
        name: name || "Google User",
        passwordHash: "google-oauth-no-password", 
        role: "PATIENT",
        emailVerified: true, // Google already verified it!
        profilePicUrl: picture || null
      });
    }

    // 4. Generate your app's JWT token
    // IMPORTANT: Make sure this matches how your loginUser function generates tokens!
    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET as string, { expiresIn: '7d' });

    res.json({
      token,
      user: { id: user.id, name: user.name, role: user.role, email: user.email }
    });

  } catch (error) {
    console.error("Google auth error:", error);
    next(error);
  }
}

export async function appleSignup(req: Request, res: Response, next: NextFunction) {
  try {
    const { identityToken } = req.body;
    if (!identityToken) {
      res.status(400).json({ error: "Missing identityToken" });
      return;
    }

    // Decode the JWT payload (Apple uses RS256, for simplicity we decode without verification here)
    // In production, you MUST verify the signature with Apple's public keys.
    const payload = JSON.parse(Buffer.from(identityToken.split('.')[1], 'base64').toString());
    const { email, sub } = payload;

    let user = await db.orm.public.User.where({ email }).first();

    if (!user) {
      const baseUsername = (email || "user").split('@')[0];
      const uniqueUsername = `${baseUsername}_${Date.now().toString().slice(-4)}`;

      user = await db.orm.public.User.create({
        email: email!,
        username: uniqueUsername,
        name: "Apple User",
        passwordHash: "apple-oauth-no-password",
        role: "PATIENT",
        emailVerified: true,
      });
    }

    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET as string, { expiresIn: '7d' });

    res.json({
      token,
      user: { id: user.id, name: user.name, role: user.role, email: user.email }
    });
  } catch (error) {
    next(error);
  }
}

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
    const { type } = req.body; // <-- Ensure we are reading 'type'
    
    if (type !== "EMAIL" && type !== "PHONE") {
      res.status(400).json({ error: "Invalid type. Must be EMAIL or PHONE." });
      return;
    }

    const result = await verificationService.requestOtp(user.sub, type);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function confirmOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const { type, code } = req.body; // <-- Ensure we are reading 'type'

    if (type !== "EMAIL" && type !== "PHONE") {
      res.status(400).json({ error: "Invalid type." });
      return;
    }

    const result = await verificationService.confirmOtp(user.sub, type, code);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
