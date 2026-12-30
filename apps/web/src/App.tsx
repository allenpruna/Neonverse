import React, { useEffect, useCallback } from "react";
import { useAuth } from "./hooks/useAuth";
import { Join } from "./components/Auth";
import { World } from "./components/World";

export default function App() {
  const { loadMe, isAuthenticated, loading } = useAuth();

  useEffect(() => {
    loadMe();
  }, [loadMe]);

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

  if (!isAuthenticated) {
    return (
      <div className="auth-page">
        <div className="auth-card glass">
          <div className="h1" style={{ marginBottom: 6, textAlign: "center" }}>Neonverse</div>
          <div style={{ textAlign: "center", color: "#9aa3c4", marginBottom: 22, fontSize: "0.9rem" }}>EDM Social World</div>
          <Join />
        </div>
      </div>
    );
  }

  return <World />;
}
