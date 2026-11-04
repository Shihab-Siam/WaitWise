import { db } from "../prisma/db.ts";
import { generateOtp, hashOtp, verifyOtp, otpExpiry, OTP } from "../utils/otp.ts";
import { sendEmail, sendSms } from "./notify.service.ts";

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

  // FAIL-SAFE: If sending fails, return the code so the UI can show it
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
