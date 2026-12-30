import type { WebSocket } from "@fastify/websocket";
import { q } from "./db.js";
import { verifyWsTicket } from "./auth.js";
import { config } from "./config.js";

export interface Conn {
  ws: WebSocket;
  userId: string;
  username: string;
  characterId: string | null;
  x: number;
  y: number;
  z: number;
  rotation: number;
  muted: boolean;
  lastSeen: number;
}

export interface PlayerState {
  userId: string;
  username: string;
  characterId: string | null;
  x: number;
  y: number;
  z: number;
  rotation: number;
  muted: boolean;
}

/** Single in-memory realtime hub: player presence/position sync + WebRTC voice signaling. */
class Hub {
  conns = new Map<WebSocket, Conn>();
  byUser = new Map<string, Conn>();

  add(conn: Conn) {
    this.conns.set(conn.ws, conn);
    this.byUser.set(conn.userId, conn);
    q(`UPDATE users SET last_seen_at = now() WHERE id = $1`, [conn.userId]).catch(() => {});
  }

  remove(conn: Conn) {
    this.conns.delete(conn.ws);
    this.byUser.delete(conn.userId);
    this.broadcastAll({ type: "player_left", userId: conn.userId }, conn.userId);
  }

  send(conn: Conn, data: any) {
    try {
      if (conn.ws.readyState === 1) conn.ws.send(JSON.stringify(data));
    } catch {}
  }

  broadcastAll(data: any, exceptUserId?: string) {
    for (const c of this.conns.values()) {
      if (c.userId !== exceptUserId) this.send(c, data);
    }
  }

  getPlayers(): PlayerState[] {
    const out: PlayerState[] = [];
    for (const c of this.conns.values()) {
      out.push({ userId: c.userId, username: c.username, characterId: c.characterId, x: c.x, y: c.y, z: c.z, rotation: c.rotation, muted: c.muted });
    }
    return out;
  }

  move(conn: Conn, x: number, y: number, z: number, rotation: number) {
    conn.x = x; conn.y = y; conn.z = z; conn.rotation = rotation; conn.lastSeen = Date.now();
    this.broadcastAll({ type: "player_move", userId: conn.userId, x, y, z, rotation }, conn.userId);
  }

  setMute(conn: Conn, muted: boolean) {
    conn.muted = muted;
    this.broadcastAll({ type: "voice_mute", userId: conn.userId, muted }, conn.userId);
  }

  /** Forward WebRTC signaling (offer/answer/ice) to the target peer only. */
  signal(from: Conn, toUserId: string, payload: any) {
    const target = this.byUser.get(toUserId);
    if (!target) return;
    this.send(target, { type: "signal", fromUserId: from.userId, fromUsername: from.username, ...payload });
  }
}

export const hub = new Hub();
