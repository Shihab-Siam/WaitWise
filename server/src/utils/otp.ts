import crypto from "node:crypto";
import bcrypt from "bcrypt";

const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 3;
const SALT_ROUNDS = 8;

export function generateOtp(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export async function hashOtp(code: string): Promise<string> {
  return bcrypt.hash(code, SALT_ROUNDS);
}

export async function verifyOtp(code: string, hash: string): Promise<boolean> {
  return bcrypt.compare(code, hash);
}

export function otpExpiry(): Temporal.Instant {
  return Temporal.Now.instant().add({ minutes: OTP_TTL_MINUTES });
}

export const OTP = { OTP_TTL_MINUTES, OTP_MAX_ATTEMPTS };