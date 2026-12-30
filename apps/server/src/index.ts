import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import fs from "node:fs/promises";
import { config, assertProdSecrets } from "./lib/config.js";
import { pool } from "./lib/db.js";
import { initDB } from "./lib/db.js";
import { authRoutes } from "./routes/auth.js";
import { wsRoutes } from "./routes/ws.js";

assertProdSecrets();
await initDB();

const app = Fastify({ logger: true, trustProxy: config.trustProxy });
await app.register(helmet, { contentSecurityPolicy: false });
await app.register(cors, { origin: config.corsOrigin, credentials: true });
await app.register(cookie);
await app.register(rateLimit, { global: true, max: 300, timeWindow: "1 minute" });
await app.register(websocket);

app.setErrorHandler((err: any, req, reply) => {
  if (err.message === "__auth__") return;
  if (err.name === "ZodError") {
    const first = err.issues?.[0]?.message ?? "Invalid input";
    return reply.code(400).send({ error: first });
  }
  const status = err.statusCode ?? err.status ?? 500;
  if (status >= 500) app.log.error(err);
  reply.code(status).send({ error: status >= 500 ? "Internal error" : err.message });
});

await app.register(authRoutes);
await app.register(wsRoutes);

app.get("/api/health", async () => ({ ok: true, time: new Date().toISOString() }));

await app.listen({ port: config.port, host: config.host });
console.log(`Neonverse server on http://${config.host}:${config.port} (env=${config.nodeEnv})`);

for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, async () => {
  await app.close().catch(() => {}); await pool.end().catch(() => {}); process.exit(0);
});
