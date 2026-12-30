import { pool, q } from "./lib/db.js";

async function up() {
  await q(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    character_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ
  )`);

  await q(`CREATE TABLE IF NOT EXISTS user_sessions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL,
    user_agent TEXT,
    ip TEXT,
    expires_at TIMESTAMPTZ NOT NULL
  )`);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(token_hash)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id)`);

  await q(`CREATE TABLE IF NOT EXISTS characters (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    hair_color TEXT NOT NULL,
    outfit_color TEXT NOT NULL,
    accent_color TEXT NOT NULL,
    accessory TEXT NOT NULL DEFAULT 'none'
  )`);

  await q(`CREATE TABLE IF NOT EXISTS user_characters (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    character_id TEXT NOT NULL REFERENCES characters(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id)
  )`);

  // Seed character collection if empty
  const { rows: existing } = await q(`SELECT COUNT(*) AS c FROM characters`);
  if (Number(existing[0].c) === 0) {
    const chars = [
      { id: "neon_dancer", name: "Neon Dancer", hair_color: "#00f3ff", outfit_color: "#7b2cbf", accent_color: "#ff00ff", accessory: "headphones" },
      { id: "cyber_runner", name: "Cyber Runner", hair_color: "#ff00ff", outfit_color: "#00f3ff", accent_color: "#7b2cbf", accessory: "visor" },
      { id: "synth_rocker", name: "Synth Rocker", hair_color: "#b388ff", outfit_color: "#1a1a2e", accent_color: "#00f3ff", accessory: "chain" },
      { id: "vox_siren", name: "Vox Siren", hair_color: "#ff00ff", outfit_color: "#8b5cf6", accent_color: "#ff00ff", accessory: "mic" },
      { id: "grid_walker", name: "Grid Walker", hair_color: "#00f3ff", outfit_color: "#0f172a", accent_color: "#7b2cbf", accessory: "glasses" },
      { id: "pulse_wave", name: "Pulse Wave", hair_color: "#7b2cbf", outfit_color: "#00f3ff", accent_color: "#ff00ff", accessory: "gloves" },
    ];
    for (const c of chars) {
      await q(
        `INSERT INTO characters(id, name, hair_color, outfit_color, accent_color, accessory) VALUES($1,$2,$3,$4,$5,$6)`,
        [c.id, c.name, c.hair_color, c.outfit_color, c.accent_color, c.accessory],
      );
    }
  }

  // Cleanup expired sessions older than 7 days
  await q(`DELETE FROM user_sessions WHERE expires_at < now() - interval '7 days'`);

  console.log("Neonverse migration complete");
}

async function down() {
  await q(`DROP TABLE IF EXISTS user_characters CASCADE`);
  await q(`DROP TABLE IF EXISTS characters CASCADE`);
  await q(`DROP TABLE IF EXISTS user_sessions CASCADE`);
  await q(`DROP TABLE IF EXISTS users CASCADE`);
  console.log("Neonverse migration rolled back");
}

const cmd = process.argv[2];
if (cmd === "down") down().catch((e) => { console.error(e); process.exit(1); });
else up().catch((e) => { console.error(e); process.exit(1); });
