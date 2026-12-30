import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "./hooks/useAuth";
import { Login, Register } from "./components/Auth";
import { World } from "./components/World";

export default function App() {
  const { user, loadMe, isAuthenticated, loading } = useAuth();

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const [mode, setMode] = useState<"login" | "register">("login");

  const onSwitch = useCallback((e: CustomEvent) => { setMode(e.detail as "login" | "register"); }, []);

  useEffect(() => {
    window.addEventListener("switch-auth", onSwitch as any);
    return () => window.removeEventListener("switch-auth", onSwitch as any);
  }, [onSwitch]);

  if (loading) {
    return (
      <div className="auth-page">
        <div className="glass" style={{ padding: 24, width: 320, textAlign: "center" }}>
          <div className="h1" style={{ marginBottom: 8 }}>Neonverse</div>
          <div style={{ color: "#9aa3c4", fontSize: "0.9rem" }}>Loading…</div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="auth-page">
        <div className="auth-card glass">
          <div className="h1" style={{ marginBottom: 6, textAlign: "center" }}>Neonverse</div>
          <div style={{ textAlign: "center", color: "#9aa3c4", marginBottom: 22, fontSize: "0.9rem" }}>EDM Social World</div>
          <div className="auth-tabs">
            <button className={`auth-tab ${mode === "login" ? "active" : ""}`} onClick={() => setMode("login")}>Log in</button>
            <button className={`auth-tab ${mode === "register" ? "active" : ""}`} onClick={() => setMode("register")}>Register</button>
          </div>
          {mode === "login" ? <Login /> : <Register />}
        </div>
      </div>
    );
  }

  return <World />;
}

