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
  join: (username: string) =>
    request("/api/auth/join", { method: "POST", body: JSON.stringify({ username }) }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  me: () => request("/api/auth/me"),
  wsTicket: () => request("/api/auth/ws-ticket"),
};
