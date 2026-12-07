import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "waitwise_access_token";
const REFRESH_KEY = "waitwise_refresh_token";
const USER_KEY = "waitwise_user";

export type StoredUser = {
  id: number;
  email: string;
  username: string;
  name: string;
  role: "PATIENT" | "STAFF" | "ADMIN";
  profilePicUrl?: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
};

export async function setToken(token: string) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setRefreshToken(token: string) {
  await SecureStore.setItemAsync(REFRESH_KEY, token);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_KEY);
}

export async function setUser(user: StoredUser) {
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
}

export async function getUser(): Promise<StoredUser | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

/** Store a complete authenticated session returned by login or token refresh. */
export async function setSession(session: {
  accessToken: string;
  refreshToken: string;
  user: StoredUser;
}) {
  await SecureStore.setItemAsync(TOKEN_KEY, session.accessToken);
  await SecureStore.setItemAsync(REFRESH_KEY, session.refreshToken);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(session.user));
}

export async function clearToken() {
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}
