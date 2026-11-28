import axios from "axios";
import { API_URL } from "../config";
import { getToken, clearToken } from "../store/auth";
console.log("[api] baseURL =", API_URL);

export const api = axios.create({
  baseURL: API_URL,
  timeout: 60000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    if (err.response?.status === 401 && !err.config.url.includes("/auth/login")) {
      await clearToken();
    }
    return Promise.reject(err);
  }
);
