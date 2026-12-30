import { useState, useCallback } from "react";
import { api } from "../lib/api";

export interface AuthUser { id: string; username: string; characterId: string | null }

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadMe = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.me();
      setUser({ id: data.user.id, username: data.user.username, characterId: data.user.characterId ?? null });
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (username: string, email: string, password: string) => {
    setError("");
    const data = await api.register(username, email, password);
    setUser({ id: data.user.id, username: data.user.username, characterId: data.user.characterId ?? null });
    return data;
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setError("");
    const data = await api.login(username, password);
    setUser({ id: data.user.id, username: data.user.username, characterId: data.user.characterId ?? null });
    return data;
  }, []);

  const logout = useCallback(async () => {
    try { await api.logout(); } catch {}
    setUser(null);
  }, []);

  const changePassword = useCallback(async (current: string, nu: string) => {
    await api.changePassword(current, nu);
    return true;
  }, []);

  return { user, loading, error, setError, register, login, logout, loadMe, changePassword, isAuthenticated: !!user };
}
