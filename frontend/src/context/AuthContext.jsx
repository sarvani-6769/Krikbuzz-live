import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authApi } from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("krikbuzz_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem("krikbuzz_token") || null);
  const [loading, setLoading] = useState(Boolean(token));

  const clearLocalSession = useCallback(() => {
    localStorage.removeItem("krikbuzz_token");
    localStorage.removeItem("krikbuzz_user");
    setToken(null);
    setUser(null);
  }, []);

  const logout = useCallback(() => {
    // Best-effort server logout call; always clear client JWT immediately
    if (localStorage.getItem("krikbuzz_token")) {
      authApi.logout().catch(() => {});
    }
    clearLocalSession();
  }, [clearLocalSession]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let active = true;
    authApi
      .me()
      .then((res) => {
        if (!active) return;
        if (res.data?.user) {
          setUser(res.data.user);
          localStorage.setItem("krikbuzz_user", JSON.stringify(res.data.user));
        }
      })
      .catch((err) => {
        if (!active) return;
        const status = err?.response?.status;
        // Only wipe session on actual JWT rejection — never on cold-start timeouts/5xx
        if (status === 401 || status === 403 || status === 422) {
          clearLocalSession();
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, clearLocalSession]);

  const saveSession = useCallback((newToken, newUser) => {
    if (!newToken || !newUser || typeof newUser !== "object") {
      throw new Error("Invalid authentication response from server.");
    }
    localStorage.setItem("krikbuzz_token", newToken);
    localStorage.setItem("krikbuzz_user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  const login = useCallback(
    async (email, password) => {
      const res = await authApi.login({ email, password });
      if (!res.data?.token || !res.data?.user) {
        throw new Error("Invalid response from login server.");
      }
      saveSession(res.data.token, res.data.user);
      return res.data.user;
    },
    [saveSession]
  );

  const signup = useCallback(
    async (name, email, password, confirm_password) => {
      const res = await authApi.signup({ name, email, password, confirm_password });
      if (!res.data?.token || !res.data?.user) {
        throw new Error("Invalid response from signup server.");
      }
      saveSession(res.data.token, res.data.user);
      return res.data.user;
    },
    [saveSession]
  );

  const refreshUser = useCallback(async () => {
    if (!token) return null;
    const res = await authApi.me();
    setUser(res.data.user);
    localStorage.setItem("krikbuzz_user", JSON.stringify(res.data.user));
    return res.data.user;
  }, [token]);

  const updateProfile = useCallback(async (name) => {
    const res = await authApi.updateProfile({ name });
    const updated = { ...user, ...res.data.user };
    setUser(updated);
    localStorage.setItem("krikbuzz_user", JSON.stringify(updated));
    return updated;
  }, [user]);

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, signup, logout, refreshUser, updateProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
