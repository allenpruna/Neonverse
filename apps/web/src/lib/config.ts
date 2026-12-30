export const wsUrl = (() => {
  const base = (import.meta.env.VITE_WS_URL || "").replace(/\/$/, "");
  if (base) return base;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
})();

export const VOICE_MAX_DISTANCE = Number(import.meta.env.VITE_VOICE_MAX_DISTANCE ?? 14);
export const PLATFORM_SIZE = Number(import.meta.env.VITE_PLATFORM_SIZE ?? 20);
