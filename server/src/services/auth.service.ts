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
  username: string;
  passwordHash: string;
  name: string;
  phone: string | null;
  role: UserRole;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: Temporal.Instant;
  updatedAt: Temporal.Instant;
};

function sanitize(user: UserRecord) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function issueTokens(user: UserRecord) {
  const payload = { sub: user.id, email: user.email, role: user.role, emailVerified: user.emailVerified };
  return {
    accessToken: signAccessToken(payload),
    refreshToken: signRefreshToken(payload),
  };
}

export async function registerUser(input: RegisterInput) {
  const [emailTaken, usernameTaken] = await Promise.all([
    db.orm.public.User.where({ email: input.email }).first(),
    db.orm.public.User.where({ username: input.username }).first(),
  ]);

  if (emailTaken) {
    throw Object.assign(new Error("Email already registered"), { status: 409 });
  }
  if (usernameTaken) {
    throw Object.assign(new Error("Username already taken"), { status: 409 });
  }

  const passwordHash = await hashPassword(input.password);

  const user = (await db.orm.public.User.create({
    email: input.email,
    username: input.username,
    passwordHash,
    name: input.name,
    phone: input.phone ?? null,
    role: input.role ?? "PATIENT",
    profilePicUrl: input.profilePicUrl ?? null,
  })) as UserRecord;

  return { user: sanitize(user) };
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

  if (!user.emailVerified) {
    throw Object.assign(new Error("Please verify your email address before signing in."), {
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
    });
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
  if (user.role === "PATIENT" && !user.emailVerified) {
    throw Object.assign(new Error("Please verify your email address before signing in."), { status: 403 });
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

export async function findUserById(id: number): Promise<UserRecord | null> {
  return (await db.orm.public.User.where({ id }).first()) as UserRecord | null;
}

export async function checkUsernameAvailable(username: string) {
  const existing = await db.orm.public.User.where({ username }).first();
  return { username, available: !existing };
}

/** Creates the same token response shape for verified social-auth users. */
export function createUserSession(user: UserRecord) {
  return { user: sanitize(user), ...issueTokens(user) };
}
