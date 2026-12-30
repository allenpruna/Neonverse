import type { FastifyInstance } from "fastify";
import { getUserFromRequest } from "../lib/auth.js";
import { hub, Conn, PlayerState } from "../lib/hub.js";
import { config } from "../lib/config.js";

function spawnPosition() {
  const s = config.platformSize;
  const angle = Math.random() * Math.PI * 2;
  const radius = 2 + Math.random() * 4;
  return { x: Math.cos(angle) * radius, y: 0, z: Math.sin(angle) * radius };
}

export function wsRoutes(app: FastifyInstance) {
  app.get("/ws", { websocket: true }, async (socket, req) => {
    const user = await getUserFromRequest(req);
    if (!user) {
      try { socket.send(JSON.stringify({ type: "error", error: "Not authenticated" })); socket.close(4401, "unauthorized"); } catch {}
      return;
    }
    const { x, y, z } = spawnPosition();
    const conn: Conn = {
      ws: socket,
      userId: user.id,
      username: user.username,
      characterId: user.characterId ?? null,
      x, y, z, rotation: 0, muted: false, lastSeen: Date.now(),
    };
    hub.add(conn);

    const players: PlayerState[] = hub.getPlayers().filter((p) => p.userId !== user.id);
    hub.send(conn, { type: "joined", player: { userId: user.id, username: user.username, characterId: conn.characterId, x, y, z, rotation: 0, muted: false }, players });

    hub.broadcastAll({ type: "player_joined", player: { userId: user.id, username: user.username, characterId: conn.characterId, x, y, z, rotation: 0, muted: false } }, user.id);

    socket.on("message", (raw: any) => {
      let msg: any;
      try { msg = JSON.parse(typeof raw === "string" ? raw : Buffer.from(raw).toString("utf8")); } catch { return; }
      switch (msg.type) {
        case "move": {
          const x = Number(msg.x), y = Number(msg.y), z = Number(msg.z), rot = Number(msg.rotation);
          if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && Number.isFinite(rot)) hub.move(conn, x, y, z, rot);
          break;
        }
        case "voice_signal": {
          if (msg.toUserId && typeof msg.toUserId === "string") hub.signal(conn, msg.toUserId, { offer: msg.offer, answer: msg.answer, ice: msg.ice });
          break;
        }
        case "voice_mute": {
          hub.setMute(conn, msg.muted === true);
          break;
        }
      }
    });

    socket.on("close", () => hub.remove(conn));
    socket.on("error", () => hub.remove(conn));
  });
}
