import React, { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { ChibiAvatar, ChibiData } from "./ChibiAvatar";
import { api } from "../lib/api";
import { wsUrl, VOICE_MAX_DISTANCE, PLATFORM_SIZE } from "../lib/config";
import { voice } from "../lib/voice";
import { useAuth } from "../hooks/useAuth";
import SettingsPanel from "./SettingsPanel";

const ACCEL = 16, FRICTION = 7, MAX_SPEED = 6.5, RADIUS = 0.5;
const BOUND = PLATFORM_SIZE - RADIUS - 0.15;

export function World() {
  const { user, logout, changePassword, setError } = useAuth();
  const [connected, setConnected] = useState(false);
  const [players, setPlayers] = useState<Map<string, any>>(new Map());
  const [characters, setCharacters] = useState<ChibiData[]>([]);
  const [notifications, setNotifications] = useState<{ id: number; text: string; kind: string }[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const avatarsRef = useRef<Map<string, ChibiAvatar>>(new Map());
  const lightRef = useRef<THREE.PointLight | null>(null);
  const lightRef2 = useRef<THREE.PointLight | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const posRef = useRef({ x: 0, y: 0, z: 0 });
  const velRef = useRef({ x: 0, z: 0 });
  const rotRef = useRef(0);
  const movingRef = useRef(false);
  const uiOpenRef = useRef(false);
  const lastTimeRef = useRef(0);
  const animRef = useRef(0);
  const myIdRef = useRef<string | null>(null);
  const localMicInited = useRef(false);

  const addNotif = useCallback((text: string, kind = "info") => {
    setNotifications((old) => [...old, { id: Date.now(), text, kind }]);
  }, []);

  const sendWs = useCallback((payload: any) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
  }, []);

  const charFor = useCallback((id: string | null) => characters.find((c) => c.id === id) || characters[0] || null, [characters]);

  const maybeConnectVoice = useCallback((otherId: string) => {
    if (!myIdRef.current || otherId === myIdRef.current) return;
    const me = players.get(myIdRef.current!);
    const him = players.get(otherId);
    if (!me || !him) return;
    const dx = him.x - me.x, dz = him.z - me.z;
    if (Math.sqrt(dx * dx + dz * dz) > VOICE_MAX_DISTANCE) return;
    const toSignal = (payload: any) => sendWs({ type: "voice_signal", toUserId: otherId, ...payload });
    if (myIdRef.current < otherId) {
      voice.addPeer(otherId, toSignal).catch(() => {});
    }
  }, [players, sendWs]);

  const initMic = useCallback(async () => {
    if (localMicInited.current) return;
    try {
      await voice.requestMic();
      localMicInited.current = true;
      setMicEnabled(true);
      addNotif("Microphone connected", "success");
    } catch (err: any) {
      setMicEnabled(false);
      addNotif("Microphone permission denied — voice chat unavailable", "error");
    }
  }, [addNotif]);

  const handleSignal = useCallback((payload: any) => {
    const from = payload.fromUserId;
    const toSignal = (p: any) => sendWs({ type: "voice_signal", toUserId: from, ...p });
    voice.handleSignal(from, payload, toSignal).catch(() => {});
  }, [sendWs]);

  const initThree = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05050a, 0.06);

    const camera = new THREE.PerspectiveCamera(60, el.clientWidth / el.clientHeight, 0.1, 120);
    camera.position.set(0, 4, 8);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x6060a0, 0.5));

    const sun = new THREE.DirectionalLight(0x00f3ff, 1.2);
    sun.position.set(10, 20, 10);
    sun.castShadow = true;
    scene.add(sun);

    const l1 = new THREE.PointLight(0xff00ff, 1.5, 22); l1.position.set(-6, 2, -6);
    const l2 = new THREE.PointLight(0x7b2cbf, 1.2, 20); l2.position.set(6, 2, 6);
    scene.add(l1); scene.add(l2);
    lightRef.current = l1; lightRef2.current = l2;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(PLATFORM_SIZE * 2, PLATFORM_SIZE * 2),
      new THREE.MeshStandardMaterial({ color: 0x0a0a14, roughness: 0.4, metalness: 0.3 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(PLATFORM_SIZE * 2, 40, 0x00f3ff, 0x111a2a);
    grid.position.y = 0.01;
    scene.add(grid);

    const ring = new THREE.RingGeometry(PLATFORM_SIZE - 0.2, PLATFORM_SIZE, 64);
    const ringMesh = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0x00f3ff, side: THREE.DoubleSide, transparent: true, opacity: 0.35 }));
    ringMesh.rotation.x = -Math.PI / 2; ringMesh.position.y = 0.02;
    scene.add(ringMesh);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x00f3ff, emissive: 0x00f3ff, emissiveIntensity: 0.6, transparent: true, opacity: 0.25 });
    const wallGeo = new THREE.BoxGeometry(PLATFORM_SIZE * 2 + 2, 2.4, 0.4);
    const makeWall = (x: number, z: number) => {
      const w = new THREE.Mesh(wallGeo, wallMat);
      w.position.set(x, 1.2, z); w.rotation.x = 0; scene.add(w);
    };
    makeWall(0, -PLATFORM_SIZE - 0.2);
    makeWall(0, PLATFORM_SIZE + 0.2);
    const wallGeoZ = new THREE.BoxGeometry(0.4, 2.4, PLATFORM_SIZE * 2 + 2);
    const makeWallZ = (x: number, z: number) => {
      const w = new THREE.Mesh(wallGeoZ, wallMat);
      w.position.set(x, 1.2, z); scene.add(w);
    };
    makeWallZ(-PLATFORM_SIZE - 0.2, 0);
    makeWallZ(PLATFORM_SIZE + 0.2, 0);

    const pillarGeo = new THREE.CylinderGeometry(0.12, 0.12, 3, 12);
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0xff00ff, emissive: 0xff00ff, emissiveIntensity: 1 });
    const corners = [ [-PLATFORM_SIZE,-PLATFORM_SIZE], [PLATFORM_SIZE,-PLATFORM_SIZE], [-PLATFORM_SIZE,PLATFORM_SIZE], [PLATFORM_SIZE,PLATFORM_SIZE] ];
    for (const [cx, cz] of corners) {
      const p = new THREE.Mesh(pillarGeo, pillarMat); p.position.set(cx, 1.5, cz); scene.add(p);
    }

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;

    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, []);

  const onResize = () => {
    const el = containerRef.current; const camera = cameraRef.current; const renderer = rendererRef.current;
    if (!el || !camera || !renderer) return;
    camera.aspect = el.clientWidth / el.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(el.clientWidth, el.clientHeight);
  };

  const handleMovement = useCallback((dt: number) => {
    if (uiOpenRef.current) return;
    let ax = 0, az = 0;
    if (keysRef.current.has("w")) az -= 1;
    if (keysRef.current.has("s")) az += 1;
    if (keysRef.current.has("a")) ax -= 1;
    if (keysRef.current.has("d")) ax += 1;
    const len = Math.sqrt(ax * ax + az * az);
    if (len > 0) { ax /= len; az /= len; }
    velRef.current.x += ax * ACCEL * dt;
    velRef.current.z += az * ACCEL * dt;
    const fric = Math.pow(1 - FRICTION * dt, 1);
    velRef.current.x *= fric; velRef.current.z *= fric;
    const speed = Math.sqrt(velRef.current.x ** 2 + velRef.current.z ** 2);
    if (speed > MAX_SPEED) { const s = MAX_SPEED / speed; velRef.current.x *= s; velRef.current.z *= s; }
    let nx = posRef.current.x + velRef.current.x * dt;
    let nz = posRef.current.z + velRef.current.z * dt;
    nx = Math.max(-BOUND, Math.min(BOUND, nx));
    nz = Math.max(-BOUND, Math.min(BOUND, nz));
    const moved = Math.abs(nx - posRef.current.x) > 0.001 || Math.abs(nz - posRef.current.z) > 0.001;
    posRef.current.x = nx; posRef.current.z = nz;
    if (len > 0) rotRef.current = Math.atan2(ax, az);
    movingRef.current = len > 0 && speed > 0.05;
    if (moved) {
      sendWs({ type: "move", x: nx, y: posRef.current.y, z: nz, rotation: rotRef.current });
      players.forEach((p, id) => { if (id !== myIdRef.current) maybeConnectVoice(id); });
    }
  }, [maybeConnectVoice, sendWs, players]);

  const animate = useCallback((t: number) => {
    const dt = lastTimeRef.current === 0 ? 0 : (t - lastTimeRef.current) / 1000;
    lastTimeRef.current = t;
    handleMovement(dt);

    const camera = cameraRef.current; const scene = sceneRef.current;
    if (!camera || !scene) return;

    const facing = new THREE.Vector3(Math.sin(rotRef.current), 0, Math.cos(rotRef.current));
    const target = new THREE.Vector3(posRef.current.x, posRef.current.y + 3.4, posRef.current.z).add(facing.clone().multiplyScalar(-5));
    camera.position.lerp(target, 0.12);
    const look = new THREE.Vector3(posRef.current.x + facing.x * 2.5, posRef.current.y + 0.8, posRef.current.z + facing.z * 2.5);
    camera.lookAt(look);

    const time = t * 0.001;
    const l1 = lightRef.current, l2 = lightRef2.current;
    if (l1) l1.intensity = 1.2 + Math.sin(time * 2) * 0.4;
    if (l2) l2.intensity = 1.0 + Math.cos(time * 1.5) * 0.3;
    if (l1) l1.position.y = 2 + Math.sin(time * 3) * 0.3;
    if (l2) l2.position.y = 2 + Math.cos(time * 2.5) * 0.3;

    const positions = new Map<string, { x: number; z: number }>();
    players.forEach((p, id) => {
      const avatar = avatarsRef.current.get(id);
      if (avatar) {
        const isMe = id === myIdRef.current;
        avatar.setPosition(p.x, p.y, p.z);
        avatar.setMoving(isMe ? movingRef.current : false, new THREE.Vector3(p.x, 0, p.z));
        avatar.update(dt);
      }
      positions.set(id, { x: p.x, z: p.z });
    });
    if (myIdRef.current) voice.updateAllDistances(positions, posRef.current.x, posRef.current.z);

    rendererRef.current?.render(scene, camera);
    animRef.current = requestAnimationFrame(animate);
  }, [handleMovement, players]);

  useEffect(() => {
    initThree();
  }, [initThree]);

  useEffect(() => {
    lastTimeRef.current = 0;
    animRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animRef.current);
  }, [animate]);

  useEffect(() => {
    if (!user || characters.length === 0) return;
    (async () => {
      try {
        const { ticket } = await api.wsTicket();
        const ws = new WebSocket(`${wsUrl}?ticket=${encodeURIComponent(ticket)}`);
        wsRef.current = ws;
        myIdRef.current = user.id;
        voice.setLocalUserId(user.id);
        ws.onopen = () => { setConnected(true); addNotif("Connected to the world", "success"); initMic(); };
        ws.onclose = () => { setConnected(false); addNotif("Connection lost", "error"); };
        ws.onerror = () => { setConnected(false); addNotif("Connection error", "error"); };
        ws.onmessage = (ev) => {
          let msg: any;
          try { msg = JSON.parse(ev.data); } catch { return; }
          switch (msg.type) {
            case "joined": {
              posRef.current = { x: msg.player.x, y: msg.player.y, z: msg.player.z };
              rotRef.current = msg.player.rotation ?? 0;
              setPlayers(new Map(msg.players.map((p: any) => [p.userId, p])));
              msg.players.forEach((p: any) => {
                if (avatarsRef.current.has(p.userId)) return;
                const char = charFor(p.characterId);
                if (!char) return;
                const av = new ChibiAvatar(char);
                avatarsRef.current.set(p.userId, av);
                sceneRef.current?.add(av.group);
              });
              if (!avatarsRef.current.has(user.id)) {
                const char = charFor(user.characterId);
                if (!char) return;
                const av = new ChibiAvatar(char);
                avatarsRef.current.set(user.id, av);
                sceneRef.current?.add(av.group);
              }
              break;
            }
            case "player_joined": {
              setPlayers((old) => { const n = new Map(old); n.set(msg.player.userId, msg.player); return n; });
              if (!avatarsRef.current.has(msg.player.userId)) {
                const char = charFor(msg.player.characterId);
                if (!char) return;
                const av = new ChibiAvatar(char);
                avatarsRef.current.set(msg.player.userId, av);
                sceneRef.current?.add(av.group);
              }
              addNotif(`${msg.player.username} joined the world`, "info");
              maybeConnectVoice(msg.player.userId);
              break;
            }
            case "player_left": {
              setPlayers((old) => { const n = new Map(old); n.delete(msg.userId); return n; });
              const av = avatarsRef.current.get(msg.userId);
              if (av) { sceneRef.current?.remove(av.group); avatarsRef.current.delete(msg.userId); }
              voice.removePeer(msg.userId);
              addNotif(`A player left the world`, "info");
              break;
            }
            case "player_move": {
              setPlayers((old) => { const n = new Map(old); n.set(msg.userId, { ...old.get(msg.userId), x: msg.x, y: msg.y, z: msg.z, rotation: msg.rotation }); return n; });
              break;
            }
            case "signal": handleSignal(msg); break;
            case "voice_mute": {
              setPlayers((old) => { const n = new Map(old); const p = old.get(msg.userId); if (p) n.set(msg.userId, { ...p, muted: msg.muted }); return n; });
              break;
            }
          }
        };
      } catch (e) {
        addNotif("Failed to connect", "error");
      }
    })();
    return () => { wsRef.current?.close(); wsRef.current = null; setConnected(false); };
  }, [user, characters.length, addNotif, handleSignal, maybeConnectVoice, charFor]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (uiOpenRef.current) return; keysRef.current.add(e.code); };
    const up = (e: KeyboardEvent) => { keysRef.current.delete(e.code); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, []);

  useEffect(() => {
    voice.onSpeaking((uid, speaking) => {
      setPlayers((old) => { const n = new Map(old); const p = old.get(uid); if (p) n.set(uid, { ...p, speaking }); return n; });
    });
    voice.onMute((muted) => { setMicMuted(muted); sendWs({ type: "voice_mute", muted }); });
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNotifications((old) => old.filter((n) => Date.now() - n.id < 5000)), 1000);
    return () => clearInterval(t);
  }, []);

  // Fetch characters
  useEffect(() => {
    (async () => {
      try {
        const data = await fetch(`${(import.meta.env.VITE_API_URL || "")}/api/characters`).then((r) => r.json());
        setCharacters(Array.isArray(data) ? data : []);
      } catch {}
    })();
  }, []);

  const chars = [...players.entries()].filter(([id]) => id !== myIdRef.current);

  return (
    <div className="world">
      <div className="hud">
        <div className="hud-bar">
          <div className="hud-left">
            <button className="settings-btn" onClick={(e) => { e.stopPropagation(); setSettingsOpen(true); uiOpenRef.current = true; }} title="Settings">⚙</button>
            <button className={`mic-btn ${micEnabled ? (micMuted ? "muted" : "active") : ""}`} onClick={() => { if (!micEnabled) { initMic(); return; } voice.setMuted(!micMuted); setMicMuted(!micMuted); }} title="Microphone">{ micEnabled ? (micMuted ? "🔇" : "🎙") : "🎙" }</button>
            <div className="username-pill">{user?.username}</div>
          </div>
          <div className="hud-center">
            <div className="status-indicator"><span className={`status-dot ${connected ? "connected" : "disconnected"}`}></span> {connected ? "In world" : "Disconnected"}</div>
          </div>
          <div className="hud-right">
            <button className="players-btn" title="Players">{chars.length}</button>
            <button className="btn" onClick={logout} style={{ padding: 6, fontSize: "0.8rem" }}>Leave</button>
          </div>
        </div>
        <div className="notifications">{notifications.map((n) => <div key={n.id} className={`notification ${n.kind === "error" ? "toast-error" : n.kind === "success" ? "toast-success" : ""}`}>{n.text}</div>)}</div>
        {chars.length > 0 && (
          <div className="players-list">
            <div className="players-header">Nearby ({chars.length})</div>
            {chars.map(([id, p]) => (
              <div key={id} className="player-item">
                <span className={`player-dot ${p.speaking ? "speaking" : ""}`} style={{ boxShadow: `0 0 ${p.speaking ? 12 : 8}px ${p.speaking ? "#00f3ff" : "#9aa3c4"}` }}></span>
                <span style={{ color: p.muted ? "#666" : "#fff", opacity: p.muted ? 0.6 : 1 }}>{p.username}{p.muted ? " (muted)" : ""}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div ref={containerRef} className="canvas-wrap" style={{ width: "100%", height: "100%" }} id="canvas-container"></div>
      {settingsOpen && <SettingsPanel user={user!} onClose={() => { setSettingsOpen(false); uiOpenRef.current = false; }} changePassword={changePassword} setError={setError} micEnabled={micEnabled} setMicEnabled={setMicEnabled} micMuted={micMuted} setMicMuted={setMicMuted} />}
    </div>
  );
}

