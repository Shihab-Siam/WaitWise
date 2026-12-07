import axios from "axios";
import type { AxiosError, InternalAxiosRequestConfig } from "axios";
import { API_URL } from "../config";
import {
  clearToken,
  getRefreshToken,
  getToken,
  setSession,
} from "../store/auth";
import type { StoredUser } from "../store/auth";

console.log("[api] baseURL =", API_URL);

export const api = axios.create({
  baseURL: API_URL,
  timeout: 60000,
  headers: { "Content-Type": "application/json" },
});

type RetryableRequestConfig = InternalAxiosRequestConfig & {
  _waitwiseRetried?: boolean;
};

type RefreshResponse = {
  accessToken: string;
  refreshToken: string;
  user: StoredUser;
};

// All simultaneous 401 responses share one refresh request.
let refreshInFlight: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        throw new Error("Your session has expired. Please sign in again.");
      }

      // Use the bare axios client so the refresh request cannot recursively
      // enter this API instance's 401 interceptor.
      const response = await axios.post<RefreshResponse>(
        `${API_URL.replace(/\/$/, "")}/api/auth/refresh`,
        { refreshToken },
        {
          timeout: 20000,
          headers: { "Content-Type": "application/json" },
        }
      );

      const session = response.data;
      if (!session?.accessToken || !session?.refreshToken || !session?.user) {
        throw new Error("The server returned an incomplete refreshed session.");
      }

      await setSession(session);
      return session.accessToken;
    })().finally(() => {
      refreshInFlight = null;
    });
  }

  return refreshInFlight;
}

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const requestUrl = originalRequest?.url ?? "";

    const isPublicAuthEndpoint =
      /\/api\/auth\/(login|refresh|register(?:\/resend-otp|\/verify-otp)?|google|apple|check-username|forgot-password|reset-password)(?:\?|$)/.test(requestUrl);

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._waitwiseRetried ||
      isPublicAuthEndpoint
    ) {
      return Promise.reject(error);
    }

    originalRequest._waitwiseRetried = true;

    try {
      const newAccessToken = await refreshAccessToken();
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api.request(originalRequest);
    } catch (refreshError) {
      // A rejected/expired refresh token means re-authentication is required.
      // Network failures and server 5xx responses must not erase a valid session.
      const refreshStatus = (refreshError as AxiosError).response?.status;
      const stillHasRefreshToken = await getRefreshToken();
      if (!stillHasRefreshToken || refreshStatus === 401 || refreshStatus === 403) {
        await clearToken();
      }
      return Promise.reject(refreshError);
    }
  }
);
