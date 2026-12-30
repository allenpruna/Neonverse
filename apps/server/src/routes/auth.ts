import { z } from "zod";
import type { FastifyInstance } from "fastify";
import { requireAuth, createSession, destroySession, createWsTicket, findOrCreateUser } from "../lib/auth.js";
import { q } from "../lib/db.js";

const joinSchema = z.object({
  username: z.string().trim().min(2, "Username must be at least 2 characters").max(20, "Username must be at most 20 characters").regex(/^[a-zA-Z0-9_-]+$/, "Username may only contain letters, numbers, underscores and hyphens"),
});

export function authRoutes(app: FastifyInstance) {
  app.post("/api/auth/join", async (req, reply) => {
    const body = joinSchema.parse(req.body);
    const user = await findOrCreateUser(body.username);
    await createSession(req, reply, user.id);
    return reply.code(201).send({ user: { id: user.id, username: user.username, characterId: user.characterId } });
  });

  app.get("/api/auth/me", async (req, reply) => {
    const user = await requireAuth(req, reply);
    return { user: { id: user.id, username: user.username, characterId: user.characterId } };
  });

  app.get("/api/characters", async () => {
    const { rows } = await q(`SELECT id, name, hair_color, outfit_color, accent_color, accessory FROM characters ORDER BY id`);
    return rows;
  });

  app.post("/api/auth/logout", async (req, reply) => {
    await destroySession(req, reply);
    return reply.send({ ok: true });
  });

  app.get("/api/auth/ws-ticket", async (req, reply) => {
    const user = await requireAuth(req, reply);
    return createWsTicket(user.id);
  });
}
