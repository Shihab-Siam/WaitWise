import { db } from "../prisma/db.ts";
import {
  generateOtp,
  hashOtp,
  verifyOtp,
  otpExpiry,
  OTP,
} from "../utils/otp.ts";
import { sendEmail, sendSms } from "./notify.service.ts";

type VType = "EMAIL" | "PHONE";

type UserRecord = {
  id: number;
  email: string;
  username: string;
  passwordHash: string;
  name: string;
  phone: string | null;
  role: "PATIENT" | "STAFF" | "ADMIN";
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
};

async function issueCode(userId: number, type: VType, code: string) {
  const codeHash = await hashOtp(code);
  await db.orm.public.Verification.create({
    userId,
    type,
    codeHash,
    expiresAt: otpExpiry(),
    verified: false,
    attempts: 0,
  });
}

export async function requestEmailOtp(user: UserRecord) {
  if (user.emailVerified) {
    return { alreadyVerified: true };
  }
  const code = generateOtp();
  await issueCode(user.id, "EMAIL", code);
  await sendEmail(user.email, code);
  return { sent: true, channel: "EMAIL" as const };
}

export async function requestPhoneOtp(user: UserRecord) {
  if (!user.phone) {
    throw Object.assign(new Error("No phone number on file"), { status: 400 });
  }
  if (user.phoneVerified) {
    return { alreadyVerified: true };
  }
  const code = generateOtp();
  await issueCode(user.id, "PHONE", code);
  await sendSms(user.phone, code);
  return { sent: true, channel: "PHONE" as const };
}

export async function confirmOtp(userId: number, type: VType, code: string) {
  // Prisma Next: .orderBy() uses a callback, not an object
  const pending = await db.orm.public.Verification
    .where({ userId, type, verified: false })
    .orderBy((v) => v.createdAt.desc())
    .first();

  if (!pending) {
    throw Object.assign(new Error("No pending code. Request a new one."), { status: 400 });
  }

  // Handle both Temporal.Instant and Date formats for expiresAt
  const expiresMs =
    typeof (pending.expiresAt as any).epochMilliseconds === "number"
      ? (pending.expiresAt as any).epochMilliseconds
      : (pending.expiresAt as Date).getTime();

  if (expiresMs < Date.now()) {
    throw Object.assign(new Error("Code expired. Request a new one."), { status: 400 });
  }

  if (pending.attempts >= OTP.OTP_MAX_ATTEMPTS) {
    throw Object.assign(new Error("Too many attempts. Request a new one."), { status: 429 });
  }

  const ok = await verifyOtp(code, pending.codeHash);
  if (!ok) {
    // Prisma Next: .update() takes fields directly, no { data: } wrapper
    await db.orm.public.Verification
      .where({ id: pending.id })
      .update({ attempts: pending.attempts + 1 });
    throw Object.assign(new Error("Invalid code"), { status: 401 });
  }

  await db.orm.public.Verification
    .where({ id: pending.id })
    .update({ verified: true });

  const patch =
    type === "EMAIL" ? { emailVerified: true } : { phoneVerified: true };
  await db.orm.public.User.where({ id: userId }).update(patch);

  return { verified: true, type };
}