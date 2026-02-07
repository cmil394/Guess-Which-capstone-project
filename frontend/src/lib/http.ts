import axios from "axios";
import type { AxiosInstance, InternalAxiosRequestConfig, AxiosError } from "axios";
import { getAuth } from "firebase/auth";

const api: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:5000",
  timeout: 30000,
  headers: { Accept: "application/json" },
});

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await getAuth().currentUser?.getIdToken();
  if (token) {
    config.headers = config.headers ?? {};
    (config.headers as any).Authorization = `Bearer ${token}`;
  }
  return config;
});

// tiny retry: idempotent GET + 5xx/timeout only (max 2)
api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const cfg: any = error.config || {};
  const retriable = cfg?.method === "get"
    && (error.code === "ECONNABORTED" || (error.response && error.response.status >= 500));
  cfg.__retryCount = cfg.__retryCount || 0;
  if (retriable && cfg.__retryCount < 2) {
    cfg.__retryCount++;
    return api(cfg);
  }
  return Promise.reject(error);
});

export default api;
export { api };