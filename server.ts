import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const STORE_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(STORE_DIR, 'multiplayer_store.json');
const WORLD_RADIUS_LIMIT = 580;

const VALID_VEHICLES = new Set([
  'land_cruiser_2006',
  'land_cruiser',
  'hilux',
  'corolla',
  'camry',
  'accent',
  'yemeni_taxi',
  'minibus',
  'cargo_truck',
]);

interface LeaderboardEntry {
  playerName: string;
  vehicleId: string;
  roomCode: string;
  durationSec: number;
  recordedAt: string;
}

interface PersistedStore {
  leaderboard: LeaderboardEntry[];
}

interface MpPlayer {
  id: string;
  name: string;
  vehicleId: string;
  color: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  gear: number;
  finishedSec: number | null;
  lastSeenMs: number;
  ws: WebSocket;
}

interface MpRoom {
  code: string;
  modeId: string;
  status: 'lobby' | 'racing' | 'finished';
  createdAtMs: number;
  raceStartedAtMs: number | null;
  hostId: string;
  players: Map<string, MpPlayer>;
}

function loadStore(): PersistedStore {
  try {
    if (!fs.existsSync(STORE_PATH)) return { leaderboard: [] };
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as Partial<PersistedStore>;
    return {
      leaderboard: Array.isArray(parsed.leaderboard) ? parsed.leaderboard.slice(0, 50) : [],
    };
  } catch {
    return { leaderboard: [] };
  }
}

function saveStore(store: PersistedStore): void {
  try {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only sandboxes
  }
}

function sanitizeRoomCode(raw: unknown): string {
  const s = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12);
  if (s.length >= 3) return s;
  return `IBB-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function sanitizeName(raw: unknown): string {
  const s = String(raw || 'سائق إب')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 24);
  return s || 'سائق إب';
}

function sanitizeColor(raw: unknown): string {
  const s = String(raw || '#e5d7b8');
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#e5d7b8';
}

function clampNum(n: unknown, lo: number, hi: number, fallback = 0): number {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return v < lo ? lo : v > hi ? hi : v;
}

function serializePlayer(p: MpPlayer) {
  return {
    id: p.id,
    name: p.name,
    vehicleId: p.vehicleId,
    color: p.color,
    x: Number(p.x.toFixed(2)),
    y: Number(p.y.toFixed(2)),
    z: Number(p.z.toFixed(2)),
    heading: Number(p.heading.toFixed(4)),
    speed: Number(p.speed.toFixed(2)),
    gear: p.gear,
    finishedSec: p.finishedSec,
  };
}

const store = loadStore();
const rooms = new Map<string, MpRoom>();
const socketMeta = new WeakMap<WebSocket, { roomCode: string; playerId: string; alive: boolean }>();

function broadcastRoom(room: MpRoom, payload: object, excludeId?: string): void {
  const msg = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(msg);
    }
  }
}

function removePlayerFromRoom(roomCode: string, playerId: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  const removed = room.players.delete(playerId);
  if (!removed) return;

  if (room.players.size === 0) {
    rooms.delete(roomCode);
    return;
  }
  if (room.hostId === playerId) {
    const nextHost = room.players.keys().next().value;
    if (nextHost) room.hostId = nextHost;
  }
  broadcastRoom(room, {
    type: 'player_left',
    playerId,
    hostId: room.hostId,
    playerCount: room.players.size,
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/mp/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.players.size;
    res.json({
      ok: true,
      rooms: rooms.size,
      players: totalPlayers,
      serverTimeMs: Date.now(),
    });
  });

  app.get('/api/mp/rooms', (_req, res) => {
    const list = Array.from(rooms.values()).map((r) => ({
      code: r.code,
      modeId: r.modeId,
      status: r.status,
      players: r.players.size,
      hostName: r.players.get(r.hostId)?.name || '—',
    }));
    res.json({ rooms: list });
  });

  app.get('/api/mp/leaderboard', (_req, res) => {
    res.json({ leaderboard: store.leaderboard.slice(0, 20) });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/mp', maxPayload: 16 * 1024 });

  wss.on('connection', (ws) => {
    socketMeta.set(ws, { roomCode: '', playerId: '', alive: true });
    ws.send(JSON.stringify({ type: 'welcome', serverTimeMs: Date.now() }));

    ws.on('pong', () => {
      const m = socketMeta.get(ws);
      if (m) m.alive = true;
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const meta = socketMeta.get(ws);
      if (!meta) return;

      if (type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', serverTimeMs: Date.now() }));
        return;
      }

      if (type === 'join_room') {
        const roomCode = sanitizeRoomCode(msg.roomCode);
        const playerId = String(msg.playerId || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || crypto.randomUUID();
        const name = sanitizeName(msg.name);
        const rawVehicle = String(msg.vehicleId || 'land_cruiser_2006');
        const vehicleId = VALID_VEHICLES.has(rawVehicle) ? rawVehicle : 'land_cruiser_2006';
        const color = sanitizeColor(msg.color);
        const modeId = String(msg.modeId || 'multiplayer').slice(0, 24);

        // Leave previous room cleanly if switching
        if (meta.roomCode && meta.roomCode !== roomCode) {
          removePlayerFromRoom(meta.roomCode, meta.playerId);
        }

        let room = rooms.get(roomCode);
        if (!room) {
          room = {
            code: roomCode,
            modeId,
            status: 'lobby',
            createdAtMs: Date.now(),
            raceStartedAtMs: null,
            hostId: playerId,
            players: new Map(),
          };
          rooms.set(roomCode, room);
        }

        // Idempotent reconnect: close older socket for same playerId if present
        const existing = room.players.get(playerId);
        if (existing && existing.ws !== ws) {
          try {
            existing.ws.close(1000, 'reconnected');
          } catch {
            // ignore
          }
        }

        const player: MpPlayer = {
          id: playerId,
          name,
          vehicleId,
          color,
          x: clampNum(msg.x, -WORLD_RADIUS_LIMIT, WORLD_RADIUS_LIMIT, -15),
          y: clampNum(msg.y, -20, 200, 0),
          z: clampNum(msg.z, -WORLD_RADIUS_LIMIT, WORLD_RADIUS_LIMIT, -245),
          heading: clampNum(msg.heading, -Math.PI * 4, Math.PI * 4, Math.PI / 2),
          speed: 0,
          gear: 1,
          finishedSec: existing?.finishedSec ?? null,
          lastSeenMs: Date.now(),
          ws,
        };

        room.players.set(playerId, player);
        meta.roomCode = roomCode;
        meta.playerId = playerId;

        ws.send(
          JSON.stringify({
            type: 'room_snapshot',
            roomCode: room.code,
            modeId: room.modeId,
            status: room.status,
            hostId: room.hostId,
            raceStartedAtMs: room.raceStartedAtMs,
            selfId: playerId,
            players: Array.from(room.players.values()).map(serializePlayer),
          })
        );

        broadcastRoom(
          room,
          {
            type: 'player_joined',
            player: serializePlayer(player),
            hostId: room.hostId,
            playerCount: room.players.size,
          },
          playerId
        );
        return;
      }

      if (type === 'leave_room') {
        if (meta.roomCode && meta.playerId) {
          removePlayerFromRoom(meta.roomCode, meta.playerId);
          meta.roomCode = '';
          meta.playerId = '';
        }
        return;
      }

      const room = meta.roomCode ? rooms.get(meta.roomCode) : undefined;
      const player = room ? room.players.get(meta.playerId) : undefined;
      if (!room || !player) return;

      if (type === 'state') {
        const nx = clampNum(msg.x, -WORLD_RADIUS_LIMIT, WORLD_RADIUS_LIMIT, player.x);
        const nz = clampNum(msg.z, -WORLD_RADIUS_LIMIT, WORLD_RADIUS_LIMIT, player.z);
        const ny = clampNum(msg.y, -20, 200, player.y);
        const speed = clampNum(msg.speed, -35, 80, player.speed);
        const heading = clampNum(msg.heading, -Math.PI * 4, Math.PI * 4, player.heading);
        const rawVehicle = String(msg.vehicleId || player.vehicleId);
        player.vehicleId = VALID_VEHICLES.has(rawVehicle) ? rawVehicle : player.vehicleId;
        player.color = sanitizeColor(msg.color ?? player.color);

        // Simple server anti-teleport check (allows generous resets / lag spikes)
        const jump = Math.hypot(nx - player.x, nz - player.z);
        if (jump < 140 || Date.now() - player.lastSeenMs > 1500) {
          player.x = nx;
          player.y = ny;
          player.z = nz;
        }
        player.heading = heading;
        player.speed = speed;
        player.gear = Math.round(clampNum(msg.gear, -1, 6, 1));
        player.lastSeenMs = Date.now();

        broadcastRoom(
          room,
          {
            type: 'player_state',
            id: player.id,
            name: player.name,
            vehicleId: player.vehicleId,
            color: player.color,
            x: Number(player.x.toFixed(2)),
            y: Number(player.y.toFixed(2)),
            z: Number(player.z.toFixed(2)),
            heading: Number(player.heading.toFixed(4)),
            speed: Number(player.speed.toFixed(2)),
            gear: player.gear,
          },
          player.id
        );
        return;
      }

      if (type === 'start_race') {
        if (room.hostId !== player.id) return;
        room.status = 'racing';
        room.raceStartedAtMs = Date.now();
        for (const p of room.players.values()) p.finishedSec = null;
        broadcastRoom(room, {
          type: 'race_started',
          roomCode: room.code,
          raceStartedAtMs: room.raceStartedAtMs,
        });
        return;
      }

      if (type === 'race_finish') {
        const now = Date.now();
        const serverElapsedSec = room.raceStartedAtMs
          ? Math.max(5, (now - room.raceStartedAtMs) / 1000)
          : clampNum(msg.durationSec, 5, 999, 60);
        if (player.finishedSec === null) {
          player.finishedSec = Number(serverElapsedSec.toFixed(2));
          store.leaderboard.push({
            playerName: player.name,
            vehicleId: player.vehicleId,
            roomCode: room.code,
            durationSec: player.finishedSec,
            recordedAt: new Date().toISOString(),
          });
          store.leaderboard.sort((a, b) => a.durationSec - b.durationSec);
          store.leaderboard = store.leaderboard.slice(0, 50);
          saveStore(store);
        }
        const standings = Array.from(room.players.values())
          .filter((p) => p.finishedSec !== null)
          .sort((a, b) => (a.finishedSec ?? 9999) - (b.finishedSec ?? 9999))
          .map((p, idx) => ({
            rank: idx + 1,
            id: p.id,
            name: p.name,
            vehicleId: p.vehicleId,
            durationSec: p.finishedSec,
          }));
        broadcastRoom(room, { type: 'race_standings', roomCode: room.code, standings });
      }
    });

    ws.on('close', () => {
      const m = socketMeta.get(ws);
      if (m && m.roomCode && m.playerId) {
        removePlayerFromRoom(m.roomCode, m.playerId);
      }
    });
  });

  // Periodic heartbeat to clear dropped sockets
  const hb = setInterval(() => {
    wss.clients.forEach((ws) => {
      const m = socketMeta.get(ws);
      if (!m || !m.alive) {
        ws.terminate();
        return;
      }
      m.alive = false;
      ws.ping();
    });
  }, 25000);
  wss.on('close', () => clearInterval(hb));

  // Serve CesiumJS static runtime assets (Workers, Assets, ThirdParty, Widgets)
  const cesiumStaticDir = path.resolve(process.cwd(), 'node_modules/cesium/Build/Cesium');
  if (fs.existsSync(cesiumStaticDir)) {
    app.use('/cesium', express.static(cesiumStaticDir, { maxAge: IS_PROD ? '7d' : 0 }));
  }

  // Attach Vite middleware in development, static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Keep Vite's real updateStyle/removeStyle/injectQuery helpers while suppressing the
    // dead port-24678 HMR WebSocket connect call that rejects in @vite/client:234:39.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const mod = await vite.transformRequest('/@vite/client');
        if (!mod?.code) return next();
        const patched = mod.code.replace(
          /transport\.connect\(createHMRHandler\(handleMessage\)\);/g,
          '/* HMR WebSocket disabled in sandbox */'
        );
        res.setHeader('Cache-Control', 'no-cache');
        res.type('application/javascript').send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/|\/ws\/|\/cesium\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`IBB CITY DRIVE server listening on http://localhost:${PORT} (WS: /ws/mp)`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
