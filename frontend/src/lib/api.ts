import axios from "axios";

// Talks to the REAL backend (backend/) - the one with actual Postgres data,
// real JWT auth enforced on every route, and real camera/scan/alert records.
// This is intentionally NOT the simulated cctv-Scanning-main API routes.
export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api",
});

api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

export const AI_SERVICE_URL = process.env.NEXT_PUBLIC_AI_SERVICE_URL || "http://localhost:8000";

// Backend origin without the /api suffix, for building /uploads/<file> image URLs
// (captured barcode/vehicle/intrusion frames) returned as imagePath on scan/alert/
// vehicle records.
export const BACKEND_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001/api").replace(/\/api\/?$/, "");
