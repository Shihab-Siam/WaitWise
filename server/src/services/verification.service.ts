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
  try {
    await sendEmail(user.email, code);
    console.log(`[OTP] Email successfully sent to ${user.email}`);
  } catch (err) {
    console.log(`[OTP] Failed to send email. OTP for ${user.email}: ${code}`);
  }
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
  try {
    await sendSms(user.phone, code);
    console.log(`[OTP] SMS successfully sent to ${user.phone}`);
  } catch (err) {
    console.log(`[OTP] Failed to send SMS. OTP for ${user.phone}: ${code}`);
  }
  return { sent: true, channel: "PHONE" as const };
}

export async function confirmOtp(userId: number, type: VType, code: string) {
  const pending = await db.orm.public.Verification
    .where({ userId, type, verified: false })
    .orderBy((v) => v.createdAt.desc())
    .first();

  if (!pending) {
    throw Object.assign(new Error("No pending code. Request a new one."), { status: 400 });
  }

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

export async function requestPasswordReset(email: string) {
  const user = await db.orm.public.User.where({ email }).first();
  if (!user) return { sent: true };

  const existing = await db.orm.public.Verification
    .where({ userId: user.id, type: "EMAIL" })
    .all();
  for (const v of existing) {
    await db.orm.public.Verification.where({ id: v.id }).delete();
  }

  const code = generateOtp();
  await issueCode(user.id, "EMAIL", code);

  try {
    await sendEmail(user.email, code);
    console.log(`[password-reset] Email successfully sent to ${user.email}`);
  } catch (err) {
    console.log(`[password-reset] Failed to send email. OTP for ${user.email}: ${code}`);
  }

  return { sent: true };
}

export async function confirmPasswordReset(
  email: string,
  code: string,
  newPassword: string
) {
  const user = await db.orm.public.User.where({ email }).first();
  if (!user) {
    throw Object.assign(new Error("Invalid email or code"), { status: 400 });
  }

  const record = await db.orm.public.Verification
    .where({ userId: user.id, type: "EMAIL", verified: false })
    .orderBy((v) => v.createdAt.desc())
    .first();

  if (!record) {
    throw Object.assign(new Error("No reset request found. Request a new code."), {
      status: 400,
    });
  }

  const expiresMs =
    typeof (record.expiresAt as any).epochMilliseconds === "number"
      ? (record.expiresAt as any).epochMilliseconds
      : (record.expiresAt as Date).getTime();

  if (expiresMs < Date.now()) {
    throw Object.assign(new Error("Code expired. Request a new one."), { status: 400 });
  }

  if (record.attempts >= OTP.OTP_MAX_ATTEMPTS) {
    throw Object.assign(new Error("Too many attempts. Request a new one."), { status: 429 });
  }

  const ok = await verifyOtp(code, record.codeHash);
  if (!ok) {
    await db.orm.public.Verification
      .where({ id: record.id })
      .update({ attempts: record.attempts + 1 });
    throw Object.assign(new Error("Invalid code"), { status: 401 });
  }

  // Update password (you need bcrypt imported for this, assuming it is above or you need to add it)
  // If bcrypt is missing at the top, add: import bcrypt from "bcrypt";
  const bcrypt = await import("bcrypt");
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.orm.public.User.where({ id: user.id }).update({ passwordHash });

  await db.orm.public.Verification
    .where({ id: record.id })
    .update({ verified: true });

  return { success: true };
}
