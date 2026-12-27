import axios from "axios";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  API_BASE_URL ||
  window.location.origin;

export const DEMO_MATCH_ID = "demo";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("krikbuzz_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authApi = {
  signup: (payload) => api.post("/api/auth/signup", payload),
  login: (payload) => api.post("/api/auth/login", payload),
  me: () => api.get("/api/auth/me"),
};

export const matchApi = {
  health: () => api.get("/api/health"),
  list: () => api.get("/api/matches"),
  get: (matchId = DEMO_MATCH_ID) => api.get(`/api/matches/${matchId}`),
  getBallsSince: (matchId = DEMO_MATCH_ID, since = 0) =>
    api.get(`/api/matches/${matchId}/balls`, { params: { since } }),
  simulate: (matchId = DEMO_MATCH_ID, action = "step") =>
    api.post(`/api/matches/${matchId}/simulate`, { action }),
};

export const predictionApi = {
  listMine: (matchId = DEMO_MATCH_ID) =>
    api.get(`/api/matches/${matchId}/predictions`),
  submit: (matchId = DEMO_MATCH_ID, payload) =>
    api.post(`/api/matches/${matchId}/predictions`, payload),
  leaderboard: (matchId = DEMO_MATCH_ID) =>
    api.get(`/api/matches/${matchId}/leaderboard`),
};

export const chatApi = {
  list: (matchId = DEMO_MATCH_ID) => api.get(`/api/matches/${matchId}/chat`),
  send: (matchId = DEMO_MATCH_ID, text) =>
    api.post(`/api/matches/${matchId}/chat`, { text }),
};

export const aiApi = {
  ask: (matchId = DEMO_MATCH_ID, question) =>
    api.post(`/api/matches/${matchId}/ask`, { question }),
};

export const adminApi = {
  overview: () => api.get("/api/admin/overview"),
};

export default api;
