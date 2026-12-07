import { db } from "../prisma/db.ts";
import { generateOtp, hashOtp, verifyOtp, otpExpiry, OTP } from "../utils/otp.ts";
import { sendEmail, sendSms } from "./notify.service.ts";
import bcrypt from "bcrypt";

function expiryMilliseconds(value: any): number {
  if (value && typeof value.epochMilliseconds === "number") return value.epochMilliseconds;
  return new Date(value as any).getTime();
}

async function latestPendingVerification(userId: number, type: "EMAIL" | "PHONE") {
  return db.orm.public.Verification
    .where({ userId, type, verified: false })
    .orderBy((v) => v.createdAt.desc())
    .first();
}

// ─── NEW OTP LOGIC (For Verify Screen) ───
export async function requestOtp(userId: number, type: "EMAIL" | "PHONE") {
  const user = await db.orm.public.User.where({ id: userId }).first();
  if (!user) throw new Error("User not found");

  const target = type === "EMAIL" ? user.email : user.phone;
  if (!target) throw new Error(`No ${type.toLowerCase()} on file`);

  const code = generateOtp();
  const codeHash = await hashOtp(code);

  await db.orm.public.Verification.create({
    userId: user.id,
    type,
    codeHash,
    expiresAt: otpExpiry(),
    verified: false,
    attempts: 0,
  });

  let sent = false;
  if (type === "EMAIL") {
    sent = await sendEmail(user.email, code);
  } else {
    sent = await sendSms(user.phone!, code);
  }

  return { sent };
}

export async function confirmOtp(userId: number, type: "EMAIL" | "PHONE", code: string) {
  const pending = await latestPendingVerification(userId, type);
  if (!pending) throw Object.assign(new Error("No pending code. Request a new one."), { status: 400 });

  if (pending.attempts >= OTP.OTP_MAX_ATTEMPTS) {
    throw Object.assign(new Error("Too many incorrect attempts. Request a new code."), { status: 429 });
  }

  if (expiryMilliseconds(pending.expiresAt) <= Date.now()) {
    await db.orm.public.Verification.where({ id: pending.id }).update({ verified: true });
    throw Object.assign(new Error("Code expired. Request a new one."), { status: 400 });
  }

  const ok = await verifyOtp(code, pending.codeHash);
  if (!ok) {
    const attempts = pending.attempts + 1;
    await db.orm.public.Verification.where({ id: pending.id }).update({
      attempts,
      ...(attempts >= OTP.OTP_MAX_ATTEMPTS ? { verified: true } : {}),
    });
    throw Object.assign(new Error(attempts >= OTP.OTP_MAX_ATTEMPTS
      ? "Too many incorrect attempts. Request a new code."
      : "Invalid code"), { status: attempts >= OTP.OTP_MAX_ATTEMPTS ? 429 : 400 });
  }

  await db.orm.public.Verification.where({ id: pending.id }).update({ verified: true });
  const patch = type === "EMAIL" ? { emailVerified: true } : { phoneVerified: true };
  await db.orm.public.User.where({ id: userId }).update(patch);
  return { verified: true, type };
}

export async function requestPasswordReset(
  identifier: string,
  type: "EMAIL" | "PHONE" = "EMAIL"
) {
  const user = type === "EMAIL"
    ? await db.orm.public.User.where({ email: identifier }).first()
    : await db.orm.public.User.where({ phone: identifier }).first();

  // Keep the response generic so callers cannot discover registered accounts.
  if (!user || !user.emailVerified || (type === "PHONE" && !user.phoneVerified)) return { sent: true };

  const existing = await db.orm.public.Verification
    .where({ userId: user.id, type })
    .all();
  for (const record of existing) {
    if (!record.verified) {
      await db.orm.public.Verification.where({ id: record.id }).delete();
    }
  }

  const code = generateOtp();
  await db.orm.public.Verification.create({
    userId: user.id,
    type,
    codeHash: await hashOtp(code),
    expiresAt: otpExpiry(),
    verified: false,
    attempts: 0,
  });

  const sent = type === "EMAIL"
    ? await sendEmail(user.email, code)
    : await sendSms(user.phone!, code);

  if (!sent) {
    console.error(`[WaitWise] Password-reset ${type} delivery failed.`);
    throw Object.assign(new Error("We could not deliver your reset code. Please try again later."), { status: 503 });
  }

  return { sent: true };
}

export async function confirmPasswordReset(
  identifier: string,
  type: "EMAIL" | "PHONE",
  code: string,
  newPassword: string
) {
  const user = type === "EMAIL"
    ? await db.orm.public.User.where({ email: identifier }).first()
    : await db.orm.public.User.where({ phone: identifier }).first();

  if (!user || !user.emailVerified || (type === "PHONE" && !user.phoneVerified)) {
    throw Object.assign(new Error("Invalid identifier or code"), { status: 400 });
  }

  const record = await db.orm.public.Verification
    .where({ userId: user.id, type, verified: false })
    .orderBy((v) => v.createdAt.desc())
    .first();

  if (!record) {
    throw Object.assign(new Error("No reset request found or code already used"), { status: 400 });
  }

  if (record.attempts >= OTP.OTP_MAX_ATTEMPTS) {
    throw Object.assign(new Error("Too many incorrect attempts. Request a new code."), { status: 429 });
  }

  const expiryMs = expiryMilliseconds(record.expiresAt);
  if (!Number.isFinite(expiryMs) || expiryMs <= Date.now()) {
    await db.orm.public.Verification.where({ id: record.id }).update({ verified: true });
    throw Object.assign(new Error("Code expired. Request a new one."), { status: 400 });
  }

  const ok = await verifyOtp(code, record.codeHash);
  if (!ok) {
    const nextAttempts = record.attempts + 1;
    await db.orm.public.Verification.where({ id: record.id }).update({
      attempts: nextAttempts,
      ...(nextAttempts >= OTP.OTP_MAX_ATTEMPTS ? { verified: true } : {}),
    });
    throw Object.assign(
      new Error(nextAttempts >= OTP.OTP_MAX_ATTEMPTS
        ? "Too many incorrect attempts. Request a new code."
        : "Invalid code"),
      { status: nextAttempts >= OTP.OTP_MAX_ATTEMPTS ? 429 : 400 }
    );
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.orm.public.User.where({ id: user.id }).update({ passwordHash });
  await db.orm.public.Verification.where({ id: record.id }).update({ verified: true });

  return { success: true };
}

// ─── PUBLIC EMAIL REGISTRATION VERIFICATION ───
export async function requestRegistrationOtp(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await db.orm.public.User.where({ email: normalizedEmail }).first();
  if (!user) throw Object.assign(new Error("Registration not found. Please create your account again."), { status: 404 });
  if (user.emailVerified) throw Object.assign(new Error("This email is already verified. Please sign in."), { status: 409 });

  const oldCodes = await db.orm.public.Verification.where({ userId: user.id, type: "EMAIL", verified: false }).all();
  const lastCreatedAt = oldCodes.reduce((latest: number, record: any) => {
    return Math.max(latest, expiryMilliseconds(record.createdAt));
  }, 0);
  const waitMs = 30_000 - (Date.now() - lastCreatedAt);
  if (lastCreatedAt > 0 && waitMs > 0) {
    return {
      pendingVerification: true,
      sent: false,
      retryAfterSeconds: Math.ceil(waitMs / 1000),
      expiresInMinutes: OTP.OTP_TTL_MINUTES,
    };
  }
  for (const record of oldCodes) {
    await db.orm.public.Verification.where({ id: record.id }).update({ verified: true });
  }

  const code = generateOtp();
  await db.orm.public.Verification.create({
    userId: user.id,
    type: "EMAIL",
    codeHash: await hashOtp(code),
    expiresAt: otpExpiry(),
    verified: false,
    attempts: 0,
  });

  const sent = await sendEmail(user.email, code);
  if (!sent) console.error("[WaitWise] Registration verification email delivery failed.");
  return { pendingVerification: true, sent, expiresInMinutes: OTP.OTP_TTL_MINUTES };
}

export async function confirmRegistrationOtp(email: string, code: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await db.orm.public.User.where({ email: normalizedEmail }).first();
  if (!user) throw Object.assign(new Error("Invalid email or verification code."), { status: 400 });
  if (user.emailVerified) return { verified: true };

  const pending = await latestPendingVerification(user.id, "EMAIL");
  if (!pending) throw Object.assign(new Error("No active verification code. Request a new one."), { status: 400 });
  if (pending.attempts >= OTP.OTP_MAX_ATTEMPTS) {
    throw Object.assign(new Error("Too many incorrect attempts. Request a new code."), { status: 429 });
  }
  if (expiryMilliseconds(pending.expiresAt) <= Date.now()) {
    await db.orm.public.Verification.where({ id: pending.id }).update({ verified: true });
    throw Object.assign(new Error("Code expired. Request a new one."), { status: 400 });
  }

  const valid = await verifyOtp(code, pending.codeHash);
  if (!valid) {
    const attempts = pending.attempts + 1;
    await db.orm.public.Verification.where({ id: pending.id }).update({
      attempts,
      ...(attempts >= OTP.OTP_MAX_ATTEMPTS ? { verified: true } : {}),
    });
    throw Object.assign(new Error(attempts >= OTP.OTP_MAX_ATTEMPTS
      ? "Too many incorrect attempts. Request a new code."
      : "Invalid verification code."), { status: attempts >= OTP.OTP_MAX_ATTEMPTS ? 429 : 400 });
  }

  await db.orm.public.Verification.where({ id: pending.id }).update({ verified: true });
  await db.orm.public.User.where({ id: user.id }).update({ emailVerified: true });
  return { verified: true };
}
