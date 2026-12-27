import axios from "axios";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/$/, "");

export const SOCKET_URL = (
  import.meta.env.VITE_SOCKET_URL ||
  API_BASE_URL ||
  window.location.origin
).trim().replace(/\/$/, "");

export const DEMO_MATCH_ID = "demo";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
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
  logout: () => api.post("/api/auth/logout"),
  me: () => api.get("/api/auth/me"),
  updateProfile: (payload) => api.put("/api/auth/profile", payload),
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
  listMatches: () => api.get("/api/admin/matches"),
  createMatch: (payload) => api.post("/api/admin/matches", payload),
  updateMatch: (matchId, payload) => api.patch(`/api/admin/matches/${matchId}`, payload),
  listUsers: () => api.get("/api/admin/users"),
  updateUserRole: (userId, role) =>
    api.patch(`/api/admin/users/${userId}/role`, { role }),
  listChat: (matchId) =>
    api.get("/api/admin/chat", { params: matchId ? { matchId } : {} }),
  deleteChat: (msgId) => api.delete(`/api/admin/chat/${msgId}`),
  testModeration: (text) => api.post("/api/admin/moderation/test", { text }),
  listPredictions: () => api.get("/api/admin/predictions"),
  aiStatus: () => api.get("/api/admin/ai/status"),
};

export default api;
