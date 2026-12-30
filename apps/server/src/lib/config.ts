import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../../../..");

dotenv.config({ path: path.resolve(root, ".env") });

function int(v: string | undefined, dflt: number) {
  const n = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : dflt;
}

export const config = {
  port: int(process.env.PORT, 8787),
  host: process.env.HOST ?? "0.0.0.0",
  nodeEnv: process.env.NODE_ENV ?? "development",
  databaseUrl:
    process.env.DATABASE_URL ?? "postgres://neonverse:neonverse_dev_only@localhost:5433/neonverse",
  sessionSecret: process.env.SESSION_SECRET ?? "dev-only-change-me-please-32chars!!",
  voiceMaxDistance: int(process.env.VOICE_MAX_DISTANCE, 14),
  platformSize: int(process.env.PLATFORM_SIZE, 20),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  corsOrigin: (process.env.CORS_ORIGIN ?? "http://localhost:5173")
    .split(",").map((s) => s.trim()).filter(Boolean),
  trustProxy: process.env.NODE_ENV === "production",
};

export const SESSION_COOKIE = "nv_session";
const SESSION_MS = 30 * 24 * 3600 * 1000;

export function assertProdSecrets() {
  if (config.nodeEnv === "production") {
    if ((process.env.SESSION_SECRET ?? "").length < 32) {
      throw new Error("SESSION_SECRET must be >=32 chars in production");
    }
  }
}

export { SESSION_MS };
