import jwt from "jsonwebtoken";

const ACCESS_SECRET = process.env.JWT_SECRET!;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;
const ACCESS_EXPIRES = process.env.JWT_ACCESS_EXPIRES || "15m";
const REFRESH_EXPIRES = process.env.JWT_REFRESH_EXPIRES || "30d";

export type UserRole = "PATIENT" | "STAFF" | "ADMIN";

export type JwtPayload = {
  sub: number;
  email: string;
  role: UserRole;
  emailVerified?: boolean;
};

/**
 * Convert the environment's duration string into seconds. jsonwebtoken
 * accepts a number of seconds, while its string overload requires the
 * external `ms` StringValue type. Parsing here avoids an unsafe type cast.
 */
function durationToSeconds(value: string): number {
  const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*(ms|s|sec|seconds?|m|min|minutes?|h|hours?|d|days?|w|weeks?|y|years?)$/i);

  if (!match) {
    throw new Error(
      `Invalid JWT expiry duration "${value}". Use a value such as 30d, 7d, 12h, or 15m.`,
    );
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();

  const multiplier =
    unit === "ms" ? 0.001 :
    unit === "s" || unit === "sec" || unit.startsWith("second") ? 1 :
    unit === "m" || unit === "min" || unit.startsWith("minute") ? 60 :
    unit === "h" || unit.startsWith("hour") ? 60 * 60 :
    unit === "d" || unit.startsWith("day") ? 24 * 60 * 60 :
    unit === "w" || unit.startsWith("week") ? 7 * 24 * 60 * 60 :
    365 * 24 * 60 * 60;

  const seconds = amount * multiplier;
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error(`Invalid JWT expiry duration "${value}".`);
  }

  return seconds;
}

function readPayload(token: string, secret: string): JwtPayload {
  const decoded = jwt.verify(token, secret);

  if (typeof decoded !== "object" || decoded === null) {
    throw new Error("Invalid token payload.");
  }

  const { sub, email, role, emailVerified } = decoded;

  if (
    typeof sub !== "number" ||
    typeof email !== "string" ||
    (role !== "PATIENT" && role !== "STAFF" && role !== "ADMIN")
  ) {
    throw new Error("Invalid token payload.");
  }

  if (emailVerified !== undefined && typeof emailVerified !== "boolean") {
    throw new Error("Invalid token payload.");
  }

  return { sub, email, role, emailVerified };
}

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, ACCESS_SECRET, {
    expiresIn: durationToSeconds(ACCESS_EXPIRES),
  });
}

export function signRefreshToken(payload: JwtPayload): string {
  return jwt.sign(payload, REFRESH_SECRET, {
    expiresIn: durationToSeconds(REFRESH_EXPIRES),
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  return readPayload(token, ACCESS_SECRET);
}

export function verifyRefreshToken(token: string): JwtPayload {
  return readPayload(token, REFRESH_SECRET);
}
