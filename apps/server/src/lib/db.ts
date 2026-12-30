/* ------------------------------------------------------------------ */
/* In-memory store (no persistence)                                    */
/* ------------------------------------------------------------------ */
export interface Character {
  id: string;
  name: string;
  hair_color: string;
  outfit_color: string;
  accent_color: string;
  accessory: string;
}

export interface User {
  id: string;
  username: string;
  characterId: string;
}

export interface Session {
  userId: string;
  expiresAt: number;
}

export const characters: Character[] = [
  { id: "neon_dancer", name: "Neon Dancer", hair_color: "#00f3ff", outfit_color: "#7b2cbf", accent_color: "#ff00ff", accessory: "headphones" },
  { id: "cyber_runner", name: "Cyber Runner", hair_color: "#ff00ff", outfit_color: "#00f3ff", accent_color: "#7b2cbf", accessory: "visor" },
  { id: "synth_rocker", name: "Synth Rocker", hair_color: "#b388ff", outfit_color: "#1a1a2e", accent_color: "#00f3ff", accessory: "chain" },
  { id: "vox_siren", name: "Vox Siren", hair_color: "#ff00ff", outfit_color: "#8b5cf6", accent_color: "#ff00ff", accessory: "mic" },
  { id: "grid_walker", name: "Grid Walker", hair_color: "#00f3ff", outfit_color: "#0f172a", accent_color: "#7b2cbf", accessory: "glasses" },
  { id: "pulse_wave", name: "Pulse Wave", hair_color: "#7b2cbf", outfit_color: "#00f3ff", accent_color: "#ff00ff", accessory: "gloves" },
];

const users = new Map<string, User>();
const sessions = new Map<string, Session>(); // tokenHash -> session
let nextUserId = 1;

export function listCharacters(): Character[] {
  return characters;
}

export function createUser(username: string): User {
  const id = String(nextUserId++);
  const characterId = characters[Math.floor(Math.random() * characters.length)].id;
  const user: User = { id, username, characterId };
  users.set(id, user);
  return user;
}

export function getUser(id: string): User | undefined {
  return users.get(id);
}

export function insertSession(tokenHash: string, userId: string, expiresAt: number): void {
  sessions.set(tokenHash, { userId, expiresAt });
}

export function getSession(tokenHash: string): Session | undefined {
  const s = sessions.get(tokenHash);
  if (!s) return undefined;
  if (s.expiresAt < Date.now()) {
    sessions.delete(tokenHash);
    return undefined;
  }
  return s;
}

export function deleteSession(tokenHash: string): void {
  sessions.delete(tokenHash);
}

/** No-op: nothing is persisted, so there is no last-seen to record. */
export function touchUser(_userId: string): void {}

export async function initDB(): Promise<void> {}

export const pool = { end: async () => {} };

export async function withTx<T>(fn: (c: unknown) => Promise<T>): Promise<T> {
  return fn({});
}
