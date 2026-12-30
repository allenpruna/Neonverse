import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { hashPassword, verifyPassword, requireAuth, currentUser, createSession, destroySession, createWsTicket, ensureCharacter, SESSION_COOKIE } from "../lib/auth.js";
import { q } from "../lib/db.js";

const registerSchema = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 characters").max(20, "Username must be at most 20 characters").regex(/^[a-zA-Z0-9_-]+$/, "Username may only contain letters, numbers, underscores and hyphens"),
  email: z.string().email("Invalid email address").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").regex(/[A-Za-z]/, "Password must contain a letter").regex(/[0-9]/, "Password must contain a number"),
  confirmPassword: z.string(),
}).refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

const loginSchema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").regex(/[A-Za-z]/, "New password must contain a letter").regex(/[0-9]/, "New password must contain a number"),
});

export function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/register", async (req, reply) => {
    const body = registerSchema.parse(req.body);
    const { rows } = await q(`SELECT id FROM users WHERE username = $1 OR email = $2`, [body.username, body.email]);
    if (rows.length > 0) {
      return reply.code(409).send({ error: "Username or email already in use" });
    }
    const passwordHash = await hashPassword(body.password);
    const { rows: inserted } = await q(
      `INSERT INTO users(username, email, password_hash) VALUES($1,$2,$3) RETURNING id, username`,
      [body.username, body.email, passwordHash],
    );
    const user = inserted[0];
    const characterId = await ensureCharacter(String(user.id));
    await createSession(req, reply, String(user.id));
    return reply.code(201).send({ user: { id: user.id, username: user.username, characterId } });
  });

  app.post("/api/auth/login", async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const { rows } = await q(`SELECT id, username, password_hash FROM users WHERE username = $1`, [body.username]);
    const user = rows[0];
    if (!user || !(await verifyPassword(user.password_hash, body.password))) {
      return reply.code(401).send({ error: "Invalid username or password" });
    }
    await createSession(req, reply, String(user.id));
    const characterId = await ensureCharacter(String(user.id));
    return reply.send({ user: { id: user.id, username: user.username, characterId } });
  });

  app.post("/api/auth/logout", async (req, reply) => {
    await requireAuth(req, reply);
    await destroySession(req, reply);
    return reply.send({ ok: true });
  });

  app.get("/api/auth/me", async (req, reply) => {
    const user = await requireAuth(req, reply);
    return { user: { id: user.id, username: user.username, email: user.email, characterId: user.characterId } };
  });

  app.post("/api/auth/change-password", async (req, reply) => {
    const user = await requireAuth(req, reply);
    const body = changePasswordSchema.parse(req.body);
    const { rows } = await q(`SELECT password_hash FROM users WHERE id = $1`, [user.id]);
    if (!rows[0] || !(await verifyPassword(rows[0].password_hash, body.currentPassword))) {
      return reply.code(401).send({ error: "Current password is incorrect" });
    }
    const passwordHash = await hashPassword(body.newPassword);
    await q(`UPDATE users SET password_hash = $1 WHERE id = $2`, [passwordHash, user.id]);
    return reply.send({ ok: true });
  });

  app.get("/api/auth/ws-ticket", async (req, reply) => {
    const user = await requireAuth(req, reply);
    return createWsTicket(user.id);
  });

  app.get("/api/characters", async () => {
    const { rows } = await q(`SELECT id, name, hair_color, outfit_color, accent_color, accessory FROM characters ORDER BY id`);
    return rows;
  });
}
