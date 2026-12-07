import type { Request, Response, NextFunction } from "express";
import { verifyAccessToken, type UserRole } from "../utils/jwt.ts";
import { db } from "../prisma/db.ts";

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or malformed Authorization header" });
  }

  const token = header.slice(7);
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }

  if (payload.role === "PATIENT" && payload.emailVerified !== true) {
    // Old access tokens did not contain the emailVerified claim. Check those
    // against the database so verified legacy users keep working, while
    // unverified accounts cannot reuse an old session to bypass verification.
    if (payload.emailVerified === false) {
      return res.status(403).json({ error: "Please verify your email address before using WaitWise.", code: "EMAIL_NOT_VERIFIED" });
    }
    try {
      const user = await db.orm.public.User.where({ id: payload.sub }).first();
      if (!user || !user.emailVerified) {
        return res.status(403).json({ error: "Please verify your email address before using WaitWise.", code: "EMAIL_NOT_VERIFIED" });
      }
    } catch (error) {
      console.error("[WaitWise] Auth verification lookup failed:", error);
      return res.status(503).json({ error: "Authentication service temporarily unavailable." });
    }
  }

  (req as any).user = payload;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Not authenticated" });
    if (!roles.includes(user.role)) {
      return res.status(403).json({ error: "Forbidden: insufficient role" });
    }
    next();
  };
}
