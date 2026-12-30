import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMessage, GameMode, MapId, NetPlayerUpdate, RoomSummary, ServerMessage, Team } from './src/game/types';

interface ServerPlayer extends NetPlayerUpdate {
  ws: WebSocket;
  roomId: string;
}

interface RoomState {
  id: string;
  name: string;
  mode: GameMode;
  mapId: MapId;
  maxPlayers: number;
  players: Map<string, ServerPlayer>;
  scoreCT: number;
  scoreT: number;
  roundNumber: number;
}

const VALID_MODES = new Set<GameMode>(['bomb', 'dm', '1v1', 'gungame', 'sniper', 'knife']);
const VALID_MAPS = new Set<MapId>(['mirage', 'canyon', 'citadel', 'bastion']);

const PORT = Number(process.env.PORT) || 3000;
const rooms = new Map<string, RoomState>();

function sanitizeId(raw: unknown, fallback: string, maxLen = 24): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function clampNum(raw: unknown, min: number, max: number, fallback = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
}

function sanitizeMode(raw: unknown): GameMode {
  if (typeof raw === 'string' && VALID_MODES.has(raw as GameMode)) return raw as GameMode;
  return 'dm';
}

function sanitizeMap(raw: unknown): MapId {
  if (typeof raw === 'string' && VALID_MAPS.has(raw as MapId)) return raw as MapId;
  return 'mirage';
}

function getOrCreateRoom(
  roomId: string,
  mode: GameMode = 'dm',
  mapId: MapId = 'mirage',
  name?: string,
  maxPlayers?: number,
): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    const defaultMax = mode === '1v1' ? 2 : 12;
    room = {
      id: roomId,
      name: name ? sanitizeId(name, roomId, 28) : roomId,
      mode,
      mapId,
      maxPlayers: Math.max(2, Math.min(16, typeof maxPlayers === 'number' ? Math.round(maxPlayers) : defaultMax)),
      players: new Map(),
      scoreCT: 0,
      scoreT: 0,
      roundNumber: 1,
    };
    rooms.set(roomId, room);
  }
  return room;
}

function broadcast(room: RoomState, msg: ServerMessage, excludeId?: string) {
  const payload = JSON.stringify(msg);
  room.players.forEach((p, id) => {
    if (id !== excludeId && p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  });
}

function toNetPlayer(p: ServerPlayer): NetPlayerUpdate {
  return {
    id: p.id,
    name: p.name,
    team: p.team,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    hp: p.hp,
    armor: p.armor,
    alive: p.alive,
    crouching: p.crouching,
    weaponId: p.weaponId,
    knifeModel: p.knifeModel,
    kills: p.kills,
    deaths: p.deaths,
    invulnerable: p.invulnerable,
    inDroneMode: p.inDroneMode,
  };
}

function pickSpawn(team: Team) {
  if (team === 'CT') {
    return { x: (Math.random() - 0.5) * 8, y: 1.6, z: -30.5 };
  }
  return { x: (Math.random() - 0.5) * 8, y: 1.6, z: 30.5 };
}

function applyDamage(
  room: RoomState,
  victim: ServerPlayer,
  attacker: ServerPlayer | undefined,
  damage: number,
  headshot: boolean,
  weaponId: ClientMessage extends { weaponId: infer W } ? W : never,
  viaDrone?: boolean,
) {
  // Server-authoritative invulnerability check (e.g. while piloting FPV drone)
  if (!victim.alive || victim.invulnerable || victim.inDroneMode) return;
  const dmg = Math.max(0, Math.min(200, Math.round(damage)));
  victim.hp = Math.max(0, victim.hp - dmg);
  victim.armor = Math.max(0, victim.armor - Math.round(dmg * 0.25));

  broadcast(room, {
    type: 'player:damaged',
    victimId: victim.id,
    attackerId: attacker?.id ?? '',
    damage: dmg,
    hp: victim.hp,
    armor: victim.armor,
    headshot,
    weaponId: weaponId as ServerMessage extends { type: 'player:damaged'; weaponId: infer W } ? W : never,
    viaDrone,
  });

  if (victim.hp <= 0) {
    victim.alive = false;
    victim.deaths += 1;
    if (attacker && attacker.id !== victim.id) {
      attacker.kills += 1;
      if (attacker.team === 'CT') room.scoreCT += 1;
      else room.scoreT += 1;
    }

    broadcast(room, {
      type: 'player:killed',
      victimId: victim.id,
      attackerId: attacker?.id ?? '',
      headshot,
      weaponId: weaponId as ServerMessage extends { type: 'player:killed'; weaponId: infer W } ? W : never,
      viaDrone,
      scoreCT: room.scoreCT,
      scoreT: room.scoreT,
    });

    // Auto-respawn after 3s in respawn modes (disabled in 5v5 Bomb where players revive each round)
    if (room.mode !== 'bomb') {
      setTimeout(() => {
        if (room.players.has(victim.id) && !victim.alive) {
          const sp = pickSpawn(victim.team);
          victim.x = sp.x;
          victim.y = sp.y;
          victim.z = sp.z;
          victim.hp = 100;
          victim.armor = 100;
          victim.alive = true;
          victim.invulnerable = false;
          victim.inDroneMode = false;
          broadcast(room, {
            type: 'player:respawn',
            playerId: victim.id,
            x: sp.x,
            y: sp.y,
            z: sp.z,
            hp: 100,
          });
        }
      }, 3000);
    }
  }
}

async function main() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list: RoomSummary[] = [];
    rooms.forEach((r) => {
      list.push({
        id: r.id,
        name: r.name,
        mode: r.mode,
        mapId: r.mapId,
        players: r.players.size,
        maxPlayers: r.maxPlayers,
        scoreCT: r.scoreCT,
        scoreT: r.scoreT,
      });
    });
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const heartbeatMap = new WeakMap<WebSocket, boolean>();

  wss.on('error', (err) => {
    console.error('WebSocketServer error:', err);
  });

  // Keep idle 1v1 lobbies alive behind reverse proxies (Cloud Run)
  const heartbeat = setInterval(() => {
    wss.clients.forEach((client) => {
      if (heartbeatMap.get(client) === false) {
        client.terminate();
        return;
      }
      heartbeatMap.set(client, false);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    });
  }, 25000);
  wss.on('close', () => clearInterval(heartbeat));

  wss.on('connection', (ws) => {
    heartbeatMap.set(ws, true);
    ws.on('pong', () => {
      heartbeatMap.set(ws, true);
    });
    ws.on('error', (err) => {
      console.error('WebSocket client error:', err.message);
    });

    const playerId = randomUUID().slice(0, 8);
    let currentRoom: RoomState | null = null;
    let currentPlayer: ServerPlayer | null = null;

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === 'join') {
        const roomId = sanitizeId(msg.roomId, 'mirage_1', 20);
        const mode = sanitizeMode(msg.mode);
        const mapId = sanitizeMap(msg.mapId);
        const name = sanitizeId(msg.name, `Operative-${playerId.slice(0, 4)}`, 20);

        if (currentRoom && currentPlayer) {
          currentRoom.players.delete(playerId);
          broadcast(currentRoom, { type: 'player:left', playerId });
          if (currentRoom.players.size === 0) {
            rooms.delete(currentRoom.id);
          }
        }

        currentRoom = getOrCreateRoom(roomId, mode, mapId, msg.roomName, msg.maxPlayers);
        if (currentRoom.players.size === 0) {
          currentRoom.mode = mode;
          currentRoom.mapId = mapId;
          if (msg.roomName) currentRoom.name = sanitizeId(msg.roomName, roomId, 28);
        }

        // In 1v1 duel rooms, auto-assign incoming friend to the opposing team!
        let team: Team = msg.team === 'T' ? 'T' : 'CT';
        if (currentRoom.mode === '1v1' && currentRoom.players.size === 1) {
          const existing = Array.from(currentRoom.players.values())[0];
          team = existing.team === 'CT' ? 'T' : 'CT';
        }
        const sp = pickSpawn(team);

        currentPlayer = {
          id: playerId,
          ws,
          roomId,
          name,
          team,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          yaw: team === 'CT' ? Math.PI : 0,
          pitch: 0,
          hp: 100,
          armor: 100,
          alive: true,
          crouching: false,
          weaponId: msg.weaponId || 'ak47',
          knifeModel: msg.knifeModel || 'karambit',
          kills: 0,
          deaths: 0,
          invulnerable: false,
          inDroneMode: false,
        };
        currentRoom.players.set(playerId, currentPlayer);

        const welcome: ServerMessage = {
          type: 'welcome',
          playerId,
          roomId,
          roomName: currentRoom.name,
          mode: currentRoom.mode,
          mapId: currentRoom.mapId,
          assignedTeam: team,
          players: Array.from(currentRoom.players.values()).map(toNetPlayer),
          scoreCT: currentRoom.scoreCT,
          scoreT: currentRoom.scoreT,
          roundNumber: currentRoom.roundNumber,
        };
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(welcome));
        }
        broadcast(currentRoom, { type: 'player:joined', player: toNetPlayer(currentPlayer) }, playerId);
        return;
      }

      if (!currentRoom || !currentPlayer) return;

      if (msg.type === 'state') {
        currentPlayer.x = clampNum(msg.x, -40, 40, currentPlayer.x);
        currentPlayer.y = clampNum(msg.y, -2, 20, currentPlayer.y);
        currentPlayer.z = clampNum(msg.z, -40, 40, currentPlayer.z);
        currentPlayer.yaw = clampNum(msg.yaw, -100, 100, currentPlayer.yaw);
        currentPlayer.pitch = clampNum(msg.pitch, -2, 2, currentPlayer.pitch);
        currentPlayer.crouching = Boolean(msg.crouching);
        currentPlayer.weaponId = msg.weaponId;
        currentPlayer.knifeModel = msg.knifeModel;
        currentPlayer.invulnerable = Boolean(msg.invulnerable);
        currentPlayer.inDroneMode = Boolean(msg.inDroneMode);

        broadcast(currentRoom, { type: 'player:updated', player: toNetPlayer(currentPlayer) }, playerId);
      } else if (msg.type === 'fire') {
        broadcast(currentRoom, {
          type: 'weapon:fired',
          shooterId: playerId,
          origin: msg.origin,
          dir: msg.dir,
          weaponId: msg.weaponId,
          hitPlayerId: msg.hitPlayerId,
          hitPoint: msg.hitPoint,
          headshot: msg.headshot,
          damage: msg.damage,
        }, playerId);
        if (msg.hitPlayerId && typeof msg.damage === 'number') {
          const victim = currentRoom.players.get(msg.hitPlayerId);
          if (victim) {
            applyDamage(
              currentRoom,
              victim,
              currentPlayer,
              msg.damage,
              Boolean(msg.headshot),
              msg.weaponId as never,
              false,
            );
          }
        }
      } else if (msg.type === 'hit') {
        const victim = currentRoom.players.get(msg.victimId);
        if (victim) {
          applyDamage(
            currentRoom,
            victim,
            currentPlayer,
            clampNum(msg.damage, 0, 180, 0),
            Boolean(msg.headshot),
            msg.weaponId as never,
            Boolean(msg.viaDrone),
          );
        }
      } else if (msg.type === 'grenade') {
        broadcast(currentRoom, { type: 'grenade:thrown', grenade: { ...msg.grenade, ownerId: playerId } }, playerId);
      } else if (msg.type === 'drone:launch') {
        broadcast(currentRoom, { type: 'drone:launched', drone: { ...msg.drone, ownerId: playerId } }, playerId);
      } else if (msg.type === 'drone:explode') {
        const ex = clampNum(msg.x, -45, 45, 0);
        const ey = clampNum(msg.y, -2, 30, 1);
        const ez = clampNum(msg.z, -45, 45, 0);
        const radius = clampNum(msg.radius, 1, 14, 7.5);
        const maxDmg = clampNum(msg.maxDamage, 10, 180, 130);
        broadcast(currentRoom, { type: 'drone:exploded', x: ex, y: ey, z: ez, ownerId: playerId });

        currentRoom.players.forEach((target) => {
          if (target.id === playerId && (target.invulnerable || target.inDroneMode)) return;
          if (target.team === currentPlayer?.team) return;
          const dist = Math.hypot(target.x - ex, target.y + 1 - ey, target.z - ez);
          if (dist < radius) {
            const dmg = Math.round(maxDmg * (1 - dist / radius));
            applyDamage(currentRoom!, target, currentPlayer!, dmg, false, 'drone_remote' as never, true);
          }
        });
      } else if (msg.type === 'chat') {
        const text = String(msg.text ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 140);
        if (text.length > 0 && currentPlayer) {
          broadcast(currentRoom, {
            type: 'chat',
            id: `chat_${Date.now()}_${randomUUID().slice(0, 4)}`,
            sender: currentPlayer.name,
            team: currentPlayer.team,
            text,
            timestamp: Date.now(),
          });
        }
      } else if (msg.type === 'respawn_request') {
        const sp = pickSpawn(currentPlayer.team);
        currentPlayer.x = sp.x;
        currentPlayer.y = sp.y;
        currentPlayer.z = sp.z;
        currentPlayer.hp = 100;
        currentPlayer.armor = 100;
        currentPlayer.alive = true;
        broadcast(currentRoom, {
          type: 'player:respawn',
          playerId,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          hp: 100,
        });
      }
    });

    ws.on('close', () => {
      if (currentRoom) {
        currentRoom.players.delete(playerId);
        broadcast(currentRoom, { type: 'player:left', playerId });
        if (currentRoom.players.size === 0) {
          rooms.delete(currentRoom.id);
        }
      }
    });
  });

  const distDir = path.resolve('dist');
  const distIndex = path.join(distDir, 'index.html');
  const isBundled = path.basename(process.argv[1] || '') === 'server.js';
  const isProd = (process.env.NODE_ENV === 'production' || isBundled) && fs.existsSync(distIndex);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CS2 Tactical Arena server listening on http://localhost:${PORT} (${isProd ? 'prod' : 'dev'})`);
  });
}

main().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
