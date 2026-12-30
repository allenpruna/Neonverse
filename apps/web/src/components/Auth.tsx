import { useState } from "react";
import { useAuth } from "../hooks/useAuth";

export function Join() {
  const { join, isAuthenticated, loading } = useAuth();
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");

  if (isAuthenticated) return null;

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try { await join(username); } catch (err: any) { setError(err.message || "Failed to join"); }
  };

  return (
    <form style={{ display: "flex", flexDirection: "column", gap: 14, width: "100" }} onSubmit={handle}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label>Username</label>
        <input className="input" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} placeholder="chibi_dj" />
      </div>
      {error && <p className="error-text">{error}</p>}
      <button className="btn btn-primary" disabled={loading} style={{ marginTop: 8 }}>Enter the World</button>
    </form>
  );
}
