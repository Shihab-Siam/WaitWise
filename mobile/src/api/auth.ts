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
}): Promise<StoredUser> {
  const { data } = await api.post<AuthResponse>("/api/auth/register", input);
  await setToken(data.accessToken);
  await setRefreshToken(data.refreshToken);
  await setUser(data.user);
  return data.user;
}

export async function requestPasswordReset(email: string) {
  const { data } = await api.post("/api/auth/forgot-password", { email });
  return data;
}

export async function resetPassword(email: string, code: string, newPassword: string) {
  const { data } = await api.post("/api/auth/reset-password", {
    email,
    code,
    newPassword,
  });
  return data;
}

export async function me(): Promise<StoredUser> {
  const { data } = await api.get<{ user: StoredUser }>("/api/auth/me");
  return data.user;
}
