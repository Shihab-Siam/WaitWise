import { db } from "../prisma/db.ts";
import { OAuth2Client } from 'google-auth-library';
import { createHash, createPublicKey, verify as verifySignature } from "node:crypto";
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
  registrationEmailSchema,
  registrationVerifySchema,
} from "../utils/validation.ts";

const googleClient = new OAuth2Client(process.env.GOOGLE_WEB_CLIENT_ID);

export async function googleSignup(req: Request, res: Response, next: NextFunction) {
  try {
    const idToken = req.body?.idToken;
    if (typeof idToken !== "string" || !idToken) {
      res.status(400).json({ error: "Missing Google ID token." });
      return;
    }
    if (!process.env.GOOGLE_WEB_CLIENT_ID) {
      res.status(503).json({ error: "Google sign-in is not configured on the server." });
      return;
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_WEB_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true) {
      res.status(401).json({ error: "Google did not provide a verified email address." });
      return;
    }

    const email = payload.email.trim().toLowerCase();
    let user: any = await db.orm.public.User.where({ email }).first();
    if (!user) {
      const base = (email.split("@")[0] || "googleuser").replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 20);
      let username = `${base}_${Date.now().toString().slice(-6)}`;
      user = await db.orm.public.User.create({
        email,
        username,
        name: payload.name || "Google User",
        passwordHash: "google-oauth-no-password",
        role: "PATIENT",
        emailVerified: true,
        profilePicUrl: payload.picture || null,
      });
    } else if (!user.emailVerified) {
      await db.orm.public.User.where({ id: user.id }).update({ emailVerified: true });
      user = await db.orm.public.User.where({ id: user.id }).first();
    }

    res.json(authService.createUserSession(user));
  } catch (error) {
    next(error);
  }
}

let appleJwksCache: { expiresAt: number; keys: any[] } | null = null;

async function verifyAppleIdentityToken(identityToken: string) {
  const parts = identityToken.split(".");
  if (parts.length !== 3) throw Object.assign(new Error("Invalid Apple identity token."), { status: 401 });
  const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));

  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw Object.assign(new Error("Unsupported Apple identity token."), { status: 401 });
  }

  if (!appleJwksCache || appleJwksCache.expiresAt < Date.now()) {
    const response = await fetch("https://appleid.apple.com/auth/keys");
    if (!response.ok) throw Object.assign(new Error("Could not retrieve Apple's signing keys."), { status: 503 });
    const jwks = await response.json() as { keys: any[] };
    appleJwksCache = { keys: jwks.keys || [], expiresAt: Date.now() + 60 * 60 * 1000 };
  }

  const jwk = appleJwksCache.keys.find((key) => key.kid === header.kid && key.kty === "RSA");
  if (!jwk) throw Object.assign(new Error("Apple signing key was not found."), { status: 401 });

  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const signatureValid = verifySignature(
    "RSA-SHA256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    publicKey,
    Buffer.from(parts[2], "base64url"),
  );
  if (!signatureValid) throw Object.assign(new Error("Apple identity token signature is invalid."), { status: 401 });

  const expectedAudiences = (process.env.APPLE_CLIENT_IDS || "com.waitwise.app")
    .split(",").map((value) => value.trim()).filter(Boolean);
  const audience = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (payload.iss !== "https://appleid.apple.com" ||
      !audience.some((value: string) => expectedAudiences.includes(value)) ||
      !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000) ||
      typeof payload.sub !== "string") {
    throw Object.assign(new Error("Apple identity token claims are invalid."), { status: 401 });
  }
  return payload;
}

export async function appleSignup(req: Request, res: Response, next: NextFunction) {
  try {
    const identityToken = req.body?.identityToken;
    if (typeof identityToken !== "string" || !identityToken) {
      res.status(400).json({ error: "Missing Apple identity token." });
      return;
    }

    const payload = await verifyAppleIdentityToken(identityToken);
    const appleSub = payload.sub as string;
    const appleUsername = `apple_${createHash("sha256").update(appleSub).digest("hex").slice(0, 24)}`;
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : null;
    const emailVerified = payload.email_verified === true || payload.email_verified === "true";

    // Deterministic username permits subsequent Apple sign-ins even when Apple
    // omits the email claim after the first authorization.
    let user: any = await db.orm.public.User.where({ username: appleUsername }).first();
    if (!user && email) {
      const emailOwner = await db.orm.public.User.where({ email }).first();
      if (emailOwner) {
        res.status(409).json({
          error: "This email already belongs to a WaitWise account. Sign in with that account first; automatic Apple account linking is not enabled.",
        });
        return;
      }
    }
    if (!user) {
      if (!email || !emailVerified) {
        res.status(400).json({ error: "Apple did not provide a verified email. Allow Apple to share your email and try again." });
        return;
      }
      user = await db.orm.public.User.create({
        email,
        username: appleUsername,
        name: "Apple User",
        passwordHash: "apple-oauth-no-password",
        role: "PATIENT",
        emailVerified: true,
      });
    }

    res.json(authService.createUserSession(user));
  } catch (error) {
    next(error);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = registerSchema.parse(req.body);
    const result = await authService.registerUser({ ...parsed, role: "PATIENT" });
    const delivery = await verificationService.requestRegistrationOtp(parsed.email);
    res.status(201).json({
      pendingVerification: true,
      email: parsed.email,
      emailSent: delivery.sent,
      expiresInMinutes: delivery.expiresInMinutes,
    });
  } catch (err) {
    next(err);
  }
}

export async function resendRegistrationOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = registrationEmailSchema.parse(req.body);
    const result = await verificationService.requestRegistrationOtp(parsed.email);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function verifyRegistrationOtp(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = registrationVerifySchema.parse(req.body);
    const result = await verificationService.confirmRegistrationOtp(parsed.email, parsed.code);
    res.json(result);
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
    const identifier = parsed.channel === "EMAIL" ? parsed.identifier.toLowerCase() : parsed.identifier;
    await verificationService.requestPasswordReset(identifier, parsed.channel);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = resetPasswordSchema.parse(req.body);
    await verificationService.confirmPasswordReset(
      parsed.channel === "EMAIL" ? parsed.identifier.toLowerCase() : parsed.identifier,
      parsed.channel,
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
