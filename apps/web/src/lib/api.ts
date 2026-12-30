const API = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

async function request(path: string, opts: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {};
  if (opts.body) headers["Content-Type"] = "application/json";
  Object.assign(headers, opts.headers);
  const res = await fetch(`${API}${path}`, { ...opts, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  register: (username: string, email: string, password: string) =>
    request("/api/auth/register", { method: "POST", body: JSON.stringify({ username, email, password, confirmPassword: password }) }),
  login: (username: string, password: string) =>
    request("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  me: () => request("/api/auth/me"),
  changePassword: (current: string, nu: string) =>
    request("/api/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword: current, newPassword: nu }) }),
  wsTicket: () => request("/api/auth/ws-ticket"),
};
