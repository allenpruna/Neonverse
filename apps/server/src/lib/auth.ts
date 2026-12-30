import crypto from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { config, SESSION_COOKIE, SESSION_MS } from "./config.js";
import { createUser, getUser, insertSession, getSession, deleteSession } from "./db.js";

export interface SessionUser {
  id: string;
  username: string;
  characterId: string | null;
}

const tokenHash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export async function createSession(req: FastifyRequest, reply: FastifyReply, userId: string) {
  const raw = crypto.randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_MS);
  insertSession(tokenHash(raw), userId, expires.getTime());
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
    const s = getSession(tokenHash(raw));
    if (s) {
      const u = getUser(s.userId);
      if (u) return { id: u.id, username: u.username, characterId: u.characterId ?? null };
    }
  }
  const ticket = (req as any).query?.ticket as string | undefined;
  if (ticket) {
    const userId = verifyWsTicket(ticket);
    if (userId) {
      const u = getUser(userId);
      if (u) return { id: u.id, username: u.username, characterId: u.characterId ?? null };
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

export async function destroySession(req: FastifyRequest, reply: FastifyReply) {
  const raw = (req as any).cookies?.[SESSION_COOKIE] as string | undefined;
  if (raw) deleteSession(tokenHash(raw));
  reply.clearCookie(SESSION_COOKIE, { path: "/", domain: config.cookieDomain });
}

/** Always mint a fresh user with a randomized avatar (no persistence). */
export async function findOrCreateUser(username: string): Promise<SessionUser> {
  const u = createUser(username);
  return { id: u.id, username: u.username, characterId: u.characterId };
}
