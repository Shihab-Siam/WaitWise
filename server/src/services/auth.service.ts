import { db } from "../prisma/db.ts";
import { hashPassword, verifyPassword } from "../utils/password.ts";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type UserRole,
} from "../utils/jwt.ts";
import type { RegisterInput, LoginInput } from "../utils/validation.ts";

type UserRecord = {
  id: number;
  email: string;
  passwordHash: string;
  name: string;
  phone: string | null;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
};

function sanitize(user: UserRecord) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function issueTokens(user: UserRecord) {
  const payload = { sub: user.id, email: user.email, role: user.role };
  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
  };
}

export async function registerUser(input: RegisterInput) {
  const existing = await db.orm.public.User
    .where({ email: input.email })
    .first();

  if (existing) {
    throw Object.assign(new Error("Email already registered"), { status: 409 });
  }

  const passwordHash = await hashPassword(input.password);

  // Prisma Next: fields passed directly, NOT wrapped in { data }
  const user = (await db.orm.public.User.create({
    email: input.email,
    passwordHash,
    name: input.name,
    phone: input.phone ?? null,
    role: input.role ?? "PATIENT",
  })) as UserRecord;

  return { user: sanitize(user), ...issueTokens(user) };
}

export async function loginUser(input: LoginInput) {
  const user = (await db.orm.public.User
    .where({ email: input.email })
    .first()) as UserRecord | null;

  if (!user) {
    throw Object.assign(new Error("Invalid email or password"), { status: 401 });
  }

  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    throw Object.assign(new Error("Invalid email or password"), { status: 401 });
  }

  return { user: sanitize(user), ...issueTokens(user) };
}

export async function refreshTokens(refreshToken: string) {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw Object.assign(new Error("Invalid or expired refresh token"), { status: 401 });
  }

  const user = (await db.orm.public.User
    .where({ id: payload.sub })
    .first()) as UserRecord | null;

  if (!user) {
    throw Object.assign(new Error("User not found"), { status: 401 });
  }

  return { user: sanitize(user), ...issueTokens(user) };
}

export async function getCurrentUser(userId: number) {
  const user = (await db.orm.public.User
    .where({ id: userId })
    .first()) as UserRecord | null;

  if (!user) {
    throw Object.assign(new Error("User not found"), { status: 404 });
  }

  return sanitize(user);
}
