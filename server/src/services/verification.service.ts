import { db } from "../prisma/db.ts";
import { generateOtp, hashOtp, verifyOtp, otpExpiry, OTP } from "../utils/otp.ts";
import { sendEmail, sendSms } from "./notify.service.ts";
import bcrypt from "bcrypt";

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

  return { sent, devOtp: sent ? undefined : code };
}

export async function confirmOtp(userId: number, type: "EMAIL" | "PHONE", code: string) {
  const pending = await db.orm.public.Verification
    .where({ userId, type, verified: false })
    .orderBy((v) => v.createdAt.desc())
    .first();

  if (!pending) throw new Error("No pending code.");

  const ok = await verifyOtp(code, pending.codeHash);
  if (!ok) throw new Error("Invalid code");

  await db.orm.public.Verification.where({ id: pending.id }).update({ verified: true });
  
  const patch = type === "EMAIL" ? { emailVerified: true } : { phoneVerified: true };
  await db.orm.public.User.where({ id: userId }).update(patch);

  return { verified: true, type };
}

// ─── FORGOT PASSWORD LOGIC (Restored!) ───
export async function requestPasswordReset(email: string) {
  const user = await db.orm.public.User.where({ email }).first();
  if (!user) return { sent: true }; // Don't reveal if user exists

  const existing = await db.orm.public.Verification
    .where({ userId: user.id, type: "EMAIL" })
    .all();
  for (const v of existing) {
    await db.orm.public.Verification.where({ id: v.id }).delete();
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
  if (!sent) console.log(`[DEV] Password reset OTP for ${email}: ${code}`);

  return { sent, devOtp: sent ? undefined : code };
}

export async function confirmPasswordReset(email: string, code: string, newPassword: string) {
  const user = await db.orm.public.User.where({ email }).first();
  if (!user) throw new Error("Invalid email or code");

  const record = await db.orm.public.Verification
    .where({ userId: user.id, type: "EMAIL", verified: false })
    .orderBy((v) => v.createdAt.desc())
    .first();

  if (!record) throw new Error("No reset request found.");

  const ok = await verifyOtp(code, record.codeHash);
  if (!ok) throw new Error("Invalid code");

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.orm.public.User.where({ id: user.id }).update({ passwordHash });
  await db.orm.public.Verification.where({ id: record.id }).update({ verified: true });

  return { success: true };
}
