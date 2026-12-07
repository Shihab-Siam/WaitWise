import { api } from "./client";
import { setToken, setRefreshToken, setUser, StoredUser } from "../store/auth";

type AuthResponse = {
  user: StoredUser;
  accessToken: string;
  refreshToken: string;
};

export async function login(email: string, password: string): Promise<StoredUser> {
  const { data } = await api.post<AuthResponse>("/api/auth/login", { email, password });
  await setToken(data.accessToken);
  await setRefreshToken(data.refreshToken);
  await setUser(data.user);
  return data.user;
}

export async function register(input: {
  email: string;
  username: string;
  password: string;
  name: string;
  phone?: string;
  profilePicUrl?: string;
}): Promise<{ pendingVerification: boolean; email: string; emailSent: boolean }> {
  const { data } = await api.post("/api/auth/register", input);
  return data;
}

export async function resendRegistrationCode(email: string) {
  const { data } = await api.post("/api/auth/register/resend-otp", { email });
  return data;
}

export async function verifyRegistrationCode(email: string, code: string) {
  const { data } = await api.post("/api/auth/register/verify-otp", { email, code });
  return data;
}

export type PasswordResetChannel = "EMAIL" | "PHONE";

export async function requestPasswordReset(identifier: string, channel: PasswordResetChannel) {
  const { data } = await api.post("/api/auth/forgot-password", {
    identifier,
    channel,
  });
  return data;
}

export async function resetPassword(
  identifier: string,
  channel: PasswordResetChannel,
  code: string,
  newPassword: string
) {
  const { data } = await api.post("/api/auth/reset-password", {
    identifier,
    channel,
    code,
    newPassword,
  });
  return data;
}

export async function me(): Promise<StoredUser> {
  const { data } = await api.get<{ user: StoredUser }>("/api/auth/me");
  return data.user;
}
