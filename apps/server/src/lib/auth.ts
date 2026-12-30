import argon2 from "argon2";
import crypto from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { config, SESSION_COOKIE, SESSION_MS } from "./config.js";

export { SESSION_COOKIE };
import { q } from "./db.js";

export const hashPassword = (pw: string) =>
  argon2.hash(pw, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPassword = (hash: string, pw: string) =>
  argon2.verify(hash, pw).catch(() => false);

const tokenHash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");
export function timingSafeEqualStr(a: string, b: string) {
  const ba = Buffer.from(a), bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

export interface SessionUser {
  id: string;
  username: string;
  email: string;
  characterId: string | null;
}

export async function createSession(req: FastifyRequest, reply: FastifyReply, userId: string) {
  const raw = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_MS);
  await q(
    `INSERT INTO user_sessions(user_id, token_hash, user_agent, ip, expires_at) VALUES($1,$2,$3,$4,$5)`,
    [userId, tokenHash(raw), req.headers["user-agent"] ?? null, req.ip, expires],
  );
  reply.setCookie(SESSION_COOKIE, raw, {
    httpOnly: true, sameSite: "lax", secure: config.nodeEnv === "production",
    path: "/", domain: config.cookieDomain, expires,
  });
  return raw;
}

const WS_TICKET_MS = 5 * 60 * 1000;
function wsTicketSig(payload: string): string {
  return crypto.createHmac("sha256", config.sessionSecret).update(payload).digest("base64url");
}
export function createWsTicket(userId: string): { ticket: string; expiresAt: string } {
  const payload = `${userId}.${Date.now() + WS_TICKET_MS}`;
  return { ticket: `${payload}.${wsTicketSig(payload)}`, expiresAt: new Date(Date.now() + WS_TICKET_MS).toISOString() };
}
export function verifyWsTicket(ticket: string): string | null {
  const parts = ticket.split(".");
  if (parts.length !== 3) return null;
  const [userId, exp, sig] = parts;
  if (!userId || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
  const expected = wsTicketSig(`${userId}.${exp}`);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return userId;
}

export async function getUserFromRequest(req: FastifyRequest): Promise<SessionUser | null> {
  const raw = (req as any).cookies?.[SESSION_COOKIE] as string | undefined;
  if (raw) {
    const { rows } = await q(
      `SELECT u.id, u.username, u.email, u.character_id, s.expires_at
       FROM user_sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1`,
      [tokenHash(raw)],
    );
    const row = rows[0];
    if (row && new Date(row.expires_at).getTime() >= Date.now()) {
      return { id: row.id, username: row.username, email: row.email, characterId: row.character_id ?? null };
    }
  }
  const ticket = (req as any).query?.ticket as string | undefined;
  if (ticket) {
    const userId = verifyWsTicket(ticket);
    if (userId) {
      const { rows } = await q(
        `SELECT id, username, email, character_id FROM users WHERE id = $1`, [userId],
      );
      const row = rows[0];
      if (row) return { id: row.id, username: row.username, email: row.email, characterId: row.character_id ?? null };
    }
  }
  return null;
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<SessionUser> {
  const user = await getUserFromRequest(req);
  if (!user) {
    reply.code(401).send({ error: "Not authenticated" });
    throw new Error("__auth__");
  }
  (req as any).user = user;
  return user;
}
export const currentUser = (req: FastifyRequest): SessionUser => (req as any).user;

export async function destroySession(req: FastifyRequest, reply: FastifyReply) {
  const raw = (req as any).cookies?.[SESSION_COOKIE] as string | undefined;
  if (raw) await q(`DELETE FROM user_sessions WHERE token_hash = $1`, [tokenHash(raw)]).catch(() => {});
  reply.clearCookie(SESSION_COOKIE, { path: "/", domain: config.cookieDomain });
}

export async function ensureCharacter(userId: string): Promise<string> {
  const { rows } = await q(
    `SELECT character_id FROM users WHERE id = $1`, [userId],
  );
  const existing = rows[0]?.character_id;
  if (existing) return existing;
  const { rows: chars } = await q(`SELECT id FROM characters ORDER BY id`);
  if (chars.length === 0) throw new Error("No characters available");
  const pick = chars[Math.floor(Math.random() * chars.length)].id;
  await q(`INSERT INTO user_characters(user_id, character_id) VALUES($1,$2) ON CONFLICT (user_id) DO UPDATE SET character_id = $2`, [userId, pick]);
  await q(`UPDATE users SET character_id = $1 WHERE id = $2`, [pick, userId]);
  return pick;
}
