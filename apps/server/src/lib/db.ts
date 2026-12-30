import pg from "pg";
import { config } from "./config.js";

export interface QueryResult { rows: any[]; rowCount: number; }

/* ------------------------------------------------------------------ */
/* In-memory store (fallback when Postgres is unavailable)            */
/* ------------------------------------------------------------------ */
type AnyRow = Record<string, any>;

class InMemoryDB {
  users: AnyRow[] = [];
  sessions: AnyRow[] = [];
  characters: AnyRow[] = [];
  userChars = new Map<string, string>(); // userId -> characterId

  private nextUserId = 1;

  async q(text: string, params: any[] = []): Promise<QueryResult> {
    const sql = text.trim();
    const upper = sql.toUpperCase();
    return this.handle(sql, upper, params);
  }

  private handle(sql: string, upper: string, params: any[]): QueryResult {

    // SELECT id FROM users WHERE username = $1 OR email = $2
    if (upper.startsWith("SELECT ID FROM USERS WHERE USERNAME")) {
      const [u, e] = params;
      const rows = this.users.filter((r) => r.username === u || r.email === e);
      return { rows, rowCount: rows.length };
    }
    // SELECT id, username, password_hash FROM users WHERE username = $1
    if (upper.startsWith("SELECT ID, USERNAME, PASSWORD_HASH FROM USERS WHERE USERNAME")) {
      const row = this.users.find((r) => r.username === params[0]);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    // SELECT id, username, email, character_id FROM users WHERE id = $1
    if (upper.startsWith("SELECT ID, USERNAME, EMAIL, CHARACTER_ID FROM USERS WHERE ID")) {
      const row = this.users.find((r) => r.id === params[0]);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    // SELECT u.id, u.username, u.email, u.character_id, s.expires_at FROM user_sessions s JOIN users u ... WHERE s.token_hash = $1
    if (upper.startsWith("SELECT") && upper.includes("USER_SESSIONS") && upper.includes("TOKEN_HASH")) {
      const row = this.sessions.find((s) => s.token_hash === params[0] && new Date(s.expires_at).getTime() >= Date.now());
      if (!row) return { rows: [], rowCount: 0 };
      const u = this.users.find((r) => r.id === row.user_id);
      if (!u) return { rows: [], rowCount: 0 };
      return { rows: [{ id: u.id, username: u.username, email: u.email, character_id: u.character_id, expires_at: row.expires_at }], rowCount: 1 };
    }
    // SELECT id, username, email, character_id FROM users WHERE id = $1 (ws ticket)
    if (upper.startsWith("SELECT ID, USERNAME, EMAIL, CHARACTER_ID FROM USERS WHERE ID")) {
      const row = this.users.find((r) => r.id === params[0]);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    // SELECT PASSWORD_HASH FROM USERS WHERE ID (change password)
    if (upper.startsWith("SELECT PASSWORD_HASH FROM USERS WHERE ID")) {
      const u = this.users.find((r) => r.id === params[0]);
      return { rows: u ? [{ password_hash: u.password_hash }] : [], rowCount: u ? 1 : 0 };
    }
    // INSERT INTO users ... RETURNING id, username
    if (upper.startsWith("INSERT INTO USERS")) {
      const id = String(this.nextUserId++);
      const row = { id, username: params[0], email: params[1], password_hash: params[2], character_id: null };
      this.users.push(row);
      return { rows: [{ id, username: row.username }], rowCount: 1 };
    }
    // INSERT INTO user_sessions ... 
    if (upper.startsWith("INSERT INTO USER_SESSIONS")) {
      const row = { user_id: params[0], token_hash: params[1], user_agent: params[2], ip: params[3], expires_at: params[4] };
      this.sessions.push(row);
      return { rows: [], rowCount: 1 };
    }
    // DELETE FROM user_sessions WHERE token_hash = $1
    if (upper.startsWith("DELETE FROM USER_SESSIONS")) {
      this.sessions = this.sessions.filter((s) => s.token_hash !== params[0]);
      return { rows: [], rowCount: 1 };
    }
    // UPDATE users SET password_hash = $1 WHERE id = $2
    if (upper.startsWith("UPDATE USERS SET PASSWORD_HASH")) {
      const u = this.users.find((r) => r.id === params[1]);
      if (u) u.password_hash = params[0];
      return { rows: [], rowCount: 1 };
    }
    // UPDATE users SET character_id = $1 WHERE id = $2 / user_characters upsert
    if (upper.startsWith("UPDATE USERS SET CHARACTER_ID")) {
      const u = this.users.find((r) => r.id === params[1]);
      if (u) { u.character_id = params[0]; this.userChars.set(String(params[1]), String(params[0])); }
      return { rows: [], rowCount: 1 };
    }
    if (upper.startsWith("INSERT INTO USER_CHARACTERS")) {
      this.userChars.set(String(params[0]), String(params[1]));
      return { rows: [], rowCount: 1 };
    }
    // SELECT character_id FROM users WHERE id = $1 (ensureCharacter)
    if (upper.startsWith("SELECT CHARACTER_ID FROM USERS WHERE ID")) {
      const u = this.users.find((r) => r.id === params[0]);
      return { rows: u ? [{ character_id: u.character_id }] : [], rowCount: u ? 1 : 0 };
    }
    // SELECT id FROM characters ORDER BY id
    if (upper.startsWith("SELECT ID FROM CHARACTERS")) {
      return { rows: this.characters.map((c) => ({ id: c.id })), rowCount: this.characters.length };
    }
    // INSERT INTO characters ...
    if (upper.startsWith("INSERT INTO CHARACTERS")) {
      this.characters.push({ id: params[0], name: params[1], hair_color: params[2], outfit_color: params[3], accent_color: params[4], accessory: params[5] });
      return { rows: [], rowCount: 1 };
    }
    // SELECT COUNT(*) AS c FROM characters
    if (upper.startsWith("SELECT COUNT(*)")) {
      return { rows: [{ c: this.characters.length }], rowCount: 1 };
    }
    // DELETE FROM user_sessions WHERE expires_at < now() - interval ...
    if (upper.startsWith("DELETE FROM USER_SESSIONS WHERE EXPIRES_AT")) {
      const before = Date.now();
      this.sessions = this.sessions.filter((s) => new Date(s.expires_at).getTime() >= before);
      return { rows: [], rowCount: 1 };
    }
    // UPDATE users SET last_seen_at=now() WHERE id=$1
    if (upper.startsWith("UPDATE USERS SET LAST_SEEN_AT")) {
      return { rows: [], rowCount: 1 };
    }
    // SELECT id, name, hair_color, outfit_color, accent_color, accessory FROM characters ORDER BY id
    if (upper.startsWith("SELECT ID, NAME, HAIR_COLOR, OUTFIT_COLOR, ACCENT_COLOR, ACCESSORY FROM CHARACTERS")) {
      return { rows: this.characters, rowCount: this.characters.length };
    }
    return { rows: [], rowCount: 0 };
  }

  async seed() {
    if (this.characters.length === 0) {
      const chars = [
        ["neon_dancer","Neon Dancer","#00f3ff","#7b2cbf","#ff00ff","headphones"],
        ["cyber_runner","Cyber Runner","#ff00ff","#00f3ff","#7b2cbf","visor"],
        ["synth_rocker","Synth Rocker","#b388ff","#1a1a2e","#00f3ff","chain"],
        ["vox_siren","Vox Siren","#ff00ff","#8b5cf6","#ff00ff","mic"],
        ["grid_walker","Grid Walker","#00f3ff","#0f172a","#7b2cbf","glasses"],
        ["pulse_wave","Pulse Wave","#7b2cbf","#00f3ff","#ff00ff","gloves"],
      ];
      for (const c of chars) this.q(`INSERT INTO characters(id,name,hair_color,outfit_color,accent_color,accessory) VALUES($1,$2,$3,$4,$5,$6)`, c);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Postgres driver                                                    */
/* ------------------------------------------------------------------ */
class PostgresDriver {
  pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, idleTimeoutMillis: 30_000 });
  async q(text: string, params?: any[]): Promise<QueryResult> {
    const r = await this.pool.query(text, params);
    return { rows: r.rows, rowCount: r.rowCount ?? 0 };
  }
  async seed() {
    const { rows } = await this.q(`SELECT COUNT(*) AS c FROM characters`);
    if (Number(rows[0].c) === 0) {
      const chars = [
        ["neon_dancer","Neon Dancer","#00f3ff","#7b2cbf","#ff00ff","headphones"],
        ["cyber_runner","Cyber Runner","#ff00ff","#00f3ff","#7b2cbf","visor"],
        ["synth_rocker","Synth Rocker","#b388ff","#1a1a2e","#00f3ff","chain"],
        ["vox_siren","Vox Siren","#ff00ff","#8b5cf6","#ff00ff","mic"],
        ["grid_walker","Grid Walker","#00f3ff","#0f172a","#7b2cbf","glasses"],
        ["pulse_wave","Pulse Wave","#7b2cbf","#00f3ff","#ff00ff","gloves"],
      ];
      for (const c of chars) await this.q(`INSERT INTO characters(id,name,hair_color,outfit_color,accent_color,accessory) VALUES($1,$2,$3,$4,$5,$6)`, c);
    }
    await this.q(`DELETE FROM user_sessions WHERE expires_at < now() - interval '7 days'`).catch(() => {});
  }
}

/* ------------------------------------------------------------------ */
/* Driver selection                                                   */
/* ------------------------------------------------------------------ */
let driver: any;
let usingPostgres = false;

async function pickDriver() {
  try {
    const pgDriver = new PostgresDriver();
    await pgDriver.q(`SELECT 1`);
    driver = pgDriver;
    usingPostgres = true;
    console.log("Using Postgres database");
  } catch (e) {
    console.warn("Postgres unavailable, falling back to in-memory store:", (e as Error).message);
    driver = new InMemoryDB();
    usingPostgres = false;
  }
}

export { pickDriver, usingPostgres };

export const q = (text: string, params?: any[]) => driver.q(text, params);
export const pool = (usingPostgres && (driver as any).pool) ? (driver as any).pool : { end: async () => {} };

export async function withTx<T>(fn: (c: any) => Promise<T>): Promise<T> {
  if (usingPostgres && pool) {
    const client = await pool.connect();
    try { await client.query("BEGIN"); const r = await fn(client); await client.query("COMMIT"); return r; }
    catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; }
    finally { client.release(); }
  }
  return fn({});
}

export async function migrate() {
  if (usingPostgres) {
    await q(`CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, character_id TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), last_seen_at TIMESTAMPTZ
    )`);
    await q(`CREATE TABLE IF NOT EXISTS user_sessions (
      id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL, user_agent TEXT, ip TEXT, expires_at TIMESTAMPTZ NOT NULL
    )`);
    await q(`CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON user_sessions(token_hash)`);
    await q(`CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id)`);
    await q(`CREATE TABLE IF NOT EXISTS characters (id TEXT PRIMARY KEY, name TEXT NOT NULL, hair_color TEXT NOT NULL, outfit_color TEXT NOT NULL, accent_color TEXT NOT NULL, accessory TEXT NOT NULL DEFAULT 'none')`);
    await q(`CREATE TABLE IF NOT EXISTS user_characters (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, character_id TEXT NOT NULL REFERENCES characters(id), assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id))`);
  }
  await driver.seed();
}

export async function initDB() { await pickDriver(); await migrate(); }
