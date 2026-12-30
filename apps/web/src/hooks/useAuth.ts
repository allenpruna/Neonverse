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

  const join = useCallback(async (username: string) => {
    setError("");
    const data = await api.join(username);
    setUser({ id: data.user.id, username: data.user.username, characterId: data.user.characterId ?? null });
    return data;
  }, []);

  const logout = useCallback(async () => {
    try { await api.logout(); } catch {}
    setUser(null);
  }, []);

  return { user, loading, error, setError, join, logout, loadMe, isAuthenticated: !!user };
}
