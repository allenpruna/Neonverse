import { useState } from "react";
import { useAuth } from "../hooks/useAuth";

export function Login() {
  const { login, isAuthenticated, loading } = useAuth();
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  if (isAuthenticated) return null;

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try { await login(username, password); } catch (err: any) { setError(err.message || "Login failed"); }
  };

  return (
    <form className="field" onSubmit={handle} style={{ display: "flex", flexDirection: "column", gap: 14, width: "100" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label>Username</label>
        <input className="input" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label>Password</label>
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
      </div>
      {error && <p className="error-text">{error}</p>}
      <button className="btn btn-primary" disabled={loading} style={{ marginTop: 8 }}>Enter the World</button>
      <p style={{ marginTop: 12, fontSize: "0.85rem", color: "#9aa3c4" }}>
        Don't have an account? <span style={{ color: "#00f3ff", cursor: "pointer", fontWeight: 700 }} onClick={() => { window.dispatchEvent(new CustomEvent("switch-auth", { detail: "register" })); }}>Register</span>
      </p>
      <p style={{ fontSize: "0.8rem", color: "#6b729a", marginTop: 6 }}>Forgot password? <span style={{ color: "#00f3ff", cursor: "pointer" }}>Reset via support</span></p>
    </form>
  );
}

export function Register() {
  const { register, isAuthenticated, loading } = useAuth();
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  if (isAuthenticated) return null;

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try { await register(username, email, password); } catch (err: any) { setError(err.message || "Registration failed"); }
  };

  return (
    <form style={{ display: "flex", flexDirection: "column", gap: 14, width: "100" }} onSubmit={handle}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label>Username</label>
        <input className="input" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} placeholder="chibi_dj" />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label>Email address</label>
        <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label>Password</label>
        <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label>Confirm password</label>
        <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" />
      </div>
      {error && <p className="error-text">{error}</p>}
      <button className="btn btn-primary" disabled={loading} style={{ marginTop: 6 }}>Create & Enter</button>
      <p style={{ marginTop: 12, fontSize: "0.85rem", color: "#9aa3c4" }}>
        Already have an account? <span style={{ color: "#00f3ff", cursor: "pointer", fontWeight: 700 }} onClick={() => { window.dispatchEvent(new CustomEvent("switch-auth", { detail: "login" })); }}>Log in</span>
      </p>
    </form>
  );
}

