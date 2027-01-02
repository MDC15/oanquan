import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { RoomManager } from './src/server/roomManager';
import type { ClientToServerMessage, ServerToClientMessage } from './src/game/netTypes';

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  const roomManager = new RoomManager();
  const socketsByToken = new Map<string, WebSocket>();
  const tokenBySocket = new WeakMap<WebSocket, string>();
  const lobbySubscribers = new Set<WebSocket>();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: roomManager.getRoomCount(),
      queue: roomManager.getQueueLength(),
      openRooms: roomManager.getOpenRooms().length,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function send(ws: WebSocket | undefined, msg: ServerToClientMessage) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  function broadcastToRoom(code: string, msg: ServerToClientMessage, excludeToken?: string) {
    const tokens = roomManager.getRoomTokens(code);
    for (const tok of tokens) {
      if (excludeToken && tok === excludeToken) continue;
      send(socketsByToken.get(tok), msg);
    }
  }

  function broadcastOpenRooms() {
    const payload: ServerToClientMessage = {
      type: 'rooms:updated',
      rooms: roomManager.getOpenRooms(),
      queueCount: roomManager.getQueueLength(),
    };
    for (const ws of lobbySubscribers) {
      send(ws, payload);
    }
  }

  function bindToken(ws: WebSocket, token: string) {
    const prev = tokenBySocket.get(ws);
    if (prev && prev !== token) {
      socketsByToken.delete(prev);
    }
    tokenBySocket.set(ws, token);
    socketsByToken.set(token, ws);
  }

  function makeTempToken(): string {
    return `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  wss.on('connection', (ws) => {
    const initialToken = makeTempToken();
    bindToken(ws, initialToken);

    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMessage;
      } catch {
        send(ws, { type: 'error', code: 'BAD_JSON', message: 'Dữ liệu không hợp lệ.' });
        return;
      }

      const currentToken = tokenBySocket.get(ws) ?? initialToken;

      switch (msg.type) {
        case 'ping': {
          send(ws, { type: 'pong', t: msg.t });
          break;
        }

        case 'rooms:subscribe': {
          lobbySubscribers.add(ws);
          send(ws, {
            type: 'rooms:updated',
            rooms: roomManager.getOpenRooms(),
            queueCount: roomManager.getQueueLength(),
          });
          break;
        }

        case 'rooms:unsubscribe': {
          lobbySubscribers.delete(ws);
          break;
        }

        case 'room:create': {
          const prevLeft = roomManager.leaveRoom(currentToken);
          if (prevLeft && prevLeft.room) {
            broadcastToRoom(prevLeft.code, { type: 'room:updated', room: prevLeft.room });
            broadcastToRoom(prevLeft.code, {
              type: 'opponent:left',
              name: prevLeft.leftName,
              reason: prevLeft.reason,
            });
          }
          const created = roomManager.createRoom(msg.name, msg.rules, undefined, Boolean(msg.isPrivate));
          bindToken(ws, created.token);
          send(ws, {
            type: 'room:joined',
            room: created.room,
            seat: created.seat,
            token: created.token,
          });
          broadcastOpenRooms();
          break;
        }

        case 'room:join': {
          if (!msg.token || msg.token !== currentToken) {
            const prevLeft = roomManager.leaveRoom(currentToken);
            if (prevLeft && prevLeft.room) {
              broadcastToRoom(prevLeft.code, { type: 'room:updated', room: prevLeft.room });
              broadcastToRoom(prevLeft.code, {
                type: 'opponent:left',
                name: prevLeft.leftName,
                reason: prevLeft.reason,
              });
            }
          }
          const res = roomManager.joinRoom(msg.code, msg.name, msg.token);
          if (!res.ok) {
            send(ws, { type: 'error', code: res.code, message: res.message });
            broadcastOpenRooms();
            return;
          }
          bindToken(ws, res.token);
          send(ws, {
            type: 'room:joined',
            room: res.room,
            seat: res.seat,
            token: res.token,
            isReconnect: res.isReconnect,
          });
          broadcastToRoom(res.room.code, { type: 'room:updated', room: res.room }, res.token);
          broadcastOpenRooms();
          break;
        }

        case 'room:quickmatch': {
          const prevLeft = roomManager.leaveRoom(currentToken);
          if (prevLeft && prevLeft.room) {
            broadcastToRoom(prevLeft.code, { type: 'room:updated', room: prevLeft.room });
            broadcastToRoom(prevLeft.code, {
              type: 'opponent:left',
              name: prevLeft.leftName,
              reason: prevLeft.reason,
            });
          }
          const match = roomManager.enqueueQuickMatch(currentToken, msg.name, msg.rules);
          if (!match.matched) {
            send(ws, { type: 'queue:waiting', position: match.position });
          } else {
            for (const p of match.players) {
              send(socketsByToken.get(p.token), {
                type: 'room:joined',
                room: match.room,
                seat: p.seat,
                token: p.token,
              });
            }
          }
          broadcastOpenRooms();
          break;
        }

        case 'room:leave': {
          const removedQueue = roomManager.removeFromQueue(currentToken);
          const left = roomManager.leaveRoom(currentToken);
          if (left && left.room) {
            broadcastToRoom(left.code, { type: 'room:updated', room: left.room });
            broadcastToRoom(left.code, {
              type: 'opponent:left',
              name: left.leftName,
              reason: left.reason,
            });
          }
          if (removedQueue && !left) {
            send(ws, { type: 'queue:cancelled' });
          }
          send(ws, { type: 'room:left' });
          broadcastOpenRooms();
          break;
        }

        case 'room:forfeit': {
          const res = roomManager.forfeit(currentToken);
          if (!res.ok) {
            send(ws, { type: 'error', code: res.code, message: res.message });
            return;
          }
          broadcastToRoom(res.room.code, { type: 'room:updated', room: res.room });
          broadcastToRoom(
            res.room.code,
            { type: 'opponent:left', name: res.forfeiterName, reason: 'forfeit' },
            currentToken,
          );
          broadcastOpenRooms();
          break;
        }

        case 'rps:pick': {
          const res = roomManager.submitRpsPick(currentToken, msg.choice);
          if (!res.ok) {
            send(ws, { type: 'error', code: res.code, message: res.message });
            return;
          }
          broadcastToRoom(res.room.code, { type: 'rps:updated', room: res.room });
          break;
        }

        case 'move:submit': {
          const res = roomManager.submitMove(currentToken, msg.pitIndex, msg.dir);
          if (!res.ok) {
            send(ws, { type: 'error', code: res.code, message: res.message });
            return;
          }
          broadcastToRoom(res.room.code, {
            type: 'move:applied',
            seq: res.seq,
            pitIndex: msg.pitIndex,
            dir: msg.dir,
            steps: res.steps,
            summary: res.summary,
            room: res.room,
          });
          break;
        }

        case 'pit:hover': {
          const ref = roomManager.getPlayerRef(currentToken);
          if (!ref) return;
          const validPit =
            msg.pitIndex === null || (Number.isInteger(msg.pitIndex) && msg.pitIndex >= 0 && msg.pitIndex < 12);
          if (!validPit) return;
          broadcastToRoom(
            ref.code,
            {
              type: 'opponent:hover',
              seat: ref.seat,
              pitIndex: msg.pitIndex,
              dir: msg.dir === 1 || msg.dir === -1 ? msg.dir : null,
            },
            currentToken,
          );
          break;
        }

        case 'reaction:send': {
          const ref = roomManager.getPlayerRef(currentToken);
          if (!ref || !roomManager.validateReaction(msg.reactionId)) return;
          if (!roomManager.canSendReaction(currentToken)) return;
          broadcastToRoom(ref.code, {
            type: 'reaction:received',
            seat: ref.seat,
            reactionId: msg.reactionId,
            atMs: Date.now(),
          });
          break;
        }

        case 'rematch:vote': {
          const res = roomManager.voteRematch(currentToken);
          if (!res.ok) {
            send(ws, { type: 'error', code: res.code, message: res.message });
            return;
          }
          broadcastToRoom(res.room.code, { type: 'room:updated', room: res.room });
          break;
        }
      }
    });

    ws.on('close', () => {
      lobbySubscribers.delete(ws);
      const tok = tokenBySocket.get(ws);
      if (!tok) return;
      if (socketsByToken.get(tok) === ws) {
        socketsByToken.delete(tok);
      }
      const ref = roomManager.getPlayerRef(tok);
      const updated = roomManager.markDisconnected(tok);
      if (ref && updated) {
        broadcastToRoom(ref.code, { type: 'room:updated', room: updated }, tok);
      }
      broadcastOpenRooms();
    });
  });

  // Authoritative turn timer, RPS transitions & room cleanup loop
  setInterval(() => {
    const prevRoomCount = roomManager.getOpenRooms().length;
    const events = roomManager.tick();
    for (const ev of events) {
      if (ev.targetRoom) {
        broadcastToRoom(ev.targetRoom, ev.message);
      } else if (ev.targetToken) {
        send(socketsByToken.get(ev.targetToken), ev.message);
      }
    }
    if (roomManager.getOpenRooms().length !== prevRoomCount) {
      broadcastOpenRooms();
    }
  }, 250);

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`O An Quan 3D server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
