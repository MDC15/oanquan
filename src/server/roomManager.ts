import {
  canExecuteMove,
  createInitialGameState,
  executeMove,
  getValidMoves,
} from '../game/rules';
import {
  REACTIONS,
  type MoveDirection,
  type PlayerId,
  type RuleOptions,
} from '../game/types';
import type {
  OnlinePlayerInfo,
  RoomSnapshot,
  ServerToClientMessage,
} from '../game/netTypes';

export interface PlayerSlot extends OnlinePlayerInfo {
  token: string;
  disconnectedAt: number | null;
}

export interface RoomRecord {
  code: string;
  status: 'waiting' | 'playing' | 'gameover';
  players: [PlayerSlot | null, PlayerSlot | null];
  state: ReturnType<typeof createInitialGameState>;
  startingPlayer: PlayerId;
  turnDeadlineMs: number | null;
  turnDurationMs: number;
  lastMoveSeq: number;
  createdAt: number;
  updatedAt: number;
}

export interface RoomEvent {
  targetToken?: string;
  targetRoom?: string;
  message: ServerToClientMessage;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_TURN_MS = 35000;
const RECONNECT_GRACE_MS = 45000;
const VALID_REACTION_IDS = new Set(REACTIONS.map((r) => r.id));

function sanitizeName(raw: string | undefined, fallback: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 20);
  return cleaned || fallback;
}

function randomCode(len: number, existing: Map<string, RoomRecord>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    }
    if (!existing.has(out)) return out;
  }
  return `R${Date.now().toString(36).slice(-3).toUpperCase()}`;
}

function randomToken(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export class RoomManager {
  private rooms = new Map<string, RoomRecord>();
  private tokenToRoom = new Map<string, { code: string; seat: PlayerId }>();
  private quickQueue: Array<{ token: string; name: string; rules?: Partial<RuleOptions> }> = [];
  private nowFn: () => number;
  private turnDurationMs: number;

  constructor(opts?: { now?: () => number; turnDurationMs?: number }) {
    this.nowFn = opts?.now ?? (() => Date.now());
    this.turnDurationMs = opts?.turnDurationMs ?? DEFAULT_TURN_MS;
  }

  getRoom(code: string): RoomRecord | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  getRoomCount(): number {
    return this.rooms.size;
  }

  getQueueLength(): number {
    return this.quickQueue.length;
  }

  private toSnapshot(room: RoomRecord): RoomSnapshot {
    const players: OnlinePlayerInfo[] = [];
    for (const slot of room.players) {
      if (slot) {
        players.push({
          id: slot.id,
          name: slot.name,
          seat: slot.seat,
          connected: slot.connected,
          wantsRematch: slot.wantsRematch,
        });
      }
    }
    return {
      code: room.code,
      status: room.status,
      players,
      state: room.state,
      turnDeadlineMs: room.turnDeadlineMs,
      turnDurationMs: room.turnDurationMs,
      lastMoveSeq: room.lastMoveSeq,
    };
  }

  createRoom(
    name: string,
    rules?: Partial<RuleOptions>,
    explicitToken?: string,
  ): { room: RoomSnapshot; seat: PlayerId; token: string } {
    const now = this.nowFn();
    const token = explicitToken ?? randomToken();
    const code = randomCode(4, this.rooms);

    const player: PlayerSlot = {
      id: `p-${token.slice(-6)}`,
      name: sanitizeName(name, 'Người chơi 1'),
      seat: 0,
      connected: true,
      wantsRematch: false,
      token,
      disconnectedAt: null,
    };

    const record: RoomRecord = {
      code,
      status: 'waiting',
      players: [player, null],
      state: createInitialGameState(rules, 0),
      startingPlayer: 0,
      turnDeadlineMs: null,
      turnDurationMs: this.turnDurationMs,
      lastMoveSeq: 0,
      createdAt: now,
      updatedAt: now,
    };

    this.rooms.set(code, record);
    this.tokenToRoom.set(token, { code, seat: 0 });

    return { room: this.toSnapshot(record), seat: 0, token };
  }

  joinRoom(
    rawCode: string,
    name: string,
    reconnectToken?: string,
  ):
    | { ok: true; room: RoomSnapshot; seat: PlayerId; token: string; isReconnect: boolean }
    | { ok: false; code: string; message: string } {
    const code = String(rawCode ?? '')
      .trim()
      .toUpperCase();
    const record = this.rooms.get(code);
    if (!record) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Không tìm thấy phòng chơi này.' };
    }

    const now = this.nowFn();

    // Check reconnect token first
    if (reconnectToken) {
      for (const seat of [0, 1] as PlayerId[]) {
        const slot = record.players[seat];
        if (slot && slot.token === reconnectToken) {
          slot.connected = true;
          slot.disconnectedAt = null;
          slot.name = sanitizeName(name, slot.name);
          record.updatedAt = now;
          return {
            ok: true,
            room: this.toSnapshot(record),
            seat,
            token: slot.token,
            isReconnect: true,
          };
        }
      }
    }

    // Check open seat
    const openSeat: PlayerId | null =
      record.players[0] === null ? 0 : record.players[1] === null ? 1 : null;

    if (openSeat === null) {
      return { ok: false, code: 'ROOM_FULL', message: 'Phòng này đã đủ 2 người chơi.' };
    }

    const token = randomToken();
    const slot: PlayerSlot = {
      id: `p-${token.slice(-6)}`,
      name: sanitizeName(name, `Người chơi ${openSeat + 1}`),
      seat: openSeat,
      connected: true,
      wantsRematch: false,
      token,
      disconnectedAt: null,
    };

    record.players[openSeat] = slot;
    this.tokenToRoom.set(token, { code, seat: openSeat });

    if (record.players[0] && record.players[1] && record.status === 'waiting') {
      record.status = 'playing';
      record.state = createInitialGameState(record.state.rules, record.startingPlayer);
      record.turnDeadlineMs = now + record.turnDurationMs;
    }
    record.updatedAt = now;

    return {
      ok: true,
      room: this.toSnapshot(record),
      seat: openSeat,
      token,
      isReconnect: false,
    };
  }

  enqueueQuickMatch(
    token: string,
    name: string,
    rules?: Partial<RuleOptions>,
  ):
    | { matched: false; position: number }
    | {
        matched: true;
        code: string;
        room: RoomSnapshot;
        players: [
          { token: string; seat: PlayerId },
          { token: string; seat: PlayerId },
        ];
      } {
    // Avoid duplicating same token in queue
    this.removeFromQueue(token);

    if (this.quickQueue.length > 0) {
      const opponent = this.quickQueue.shift()!;
      const created = this.createRoom(opponent.name, opponent.rules ?? rules, opponent.token);
      const joined = this.joinRoom(created.room.code, name);
      if (joined.ok) {
        // Bind the joining player's external token cleanly
        const record = this.rooms.get(created.room.code)!;
        const p1 = record.players[joined.seat]!;
        this.tokenToRoom.delete(p1.token);
        p1.token = token;
        p1.id = `p-${token.slice(-6)}`;
        this.tokenToRoom.set(token, { code: record.code, seat: joined.seat });

        return {
          matched: true,
          code: record.code,
          room: this.toSnapshot(record),
          players: [
            { token: opponent.token, seat: 0 },
            { token, seat: 1 },
          ],
        };
      }
    }

    this.quickQueue.push({ token, name, rules });
    return { matched: false, position: this.quickQueue.length };
  }

  removeFromQueue(token: string): boolean {
    const idx = this.quickQueue.findIndex((q) => q.token === token);
    if (idx >= 0) {
      this.quickQueue.splice(idx, 1);
      return true;
    }
    return false;
  }

  submitMove(
    token: string,
    pitIndex: number,
    dir: MoveDirection,
  ):
    | {
        ok: true;
        room: RoomSnapshot;
        seq: number;
        steps: ReturnType<typeof executeMove>['steps'];
        summary: ReturnType<typeof executeMove>['summary'];
      }
    | { ok: false; code: string; message: string } {
    const ref = this.tokenToRoom.get(token);
    if (!ref) return { ok: false, code: 'NOT_IN_ROOM', message: 'Bạn chưa vào phòng.' };

    const record = this.rooms.get(ref.code);
    if (!record) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Phòng không tồn tại.' };
    if (record.status !== 'playing') {
      return { ok: false, code: 'GAME_NOT_ACTIVE', message: 'Ván đấu chưa bắt đầu hoặc đã kết thúc.' };
    }
    if (record.state.turn !== ref.seat) {
      return { ok: false, code: 'NOT_YOUR_TURN', message: 'Chưa đến lượt của bạn.' };
    }
    if (!canExecuteMove(record.state, pitIndex, dir, ref.seat)) {
      return { ok: false, code: 'INVALID_MOVE', message: 'Nước đi không hợp lệ.' };
    }

    const result = executeMove(record.state, pitIndex, dir);
    const now = this.nowFn();
    record.state = result.nextState;
    record.lastMoveSeq += 1;
    record.updatedAt = now;

    if (result.summary.endedGame) {
      record.status = 'gameover';
      record.turnDeadlineMs = null;
    } else {
      record.turnDeadlineMs = now + record.turnDurationMs;
    }

    return {
      ok: true,
      room: this.toSnapshot(record),
      seq: record.lastMoveSeq,
      steps: result.steps,
      summary: result.summary,
    };
  }

  getPlayerRef(token: string): { code: string; seat: PlayerId } | undefined {
    return this.tokenToRoom.get(token);
  }

  getRoomTokens(code: string): string[] {
    const record = this.rooms.get(code.toUpperCase());
    if (!record) return [];
    return record.players.filter((p): p is PlayerSlot => p !== null).map((p) => p.token);
  }

  validateReaction(reactionId: string): boolean {
    return VALID_REACTION_IDS.has(reactionId);
  }

  voteRematch(
    token: string,
  ): { ok: true; room: RoomSnapshot; restarted: boolean } | { ok: false; code: string; message: string } {
    const ref = this.tokenToRoom.get(token);
    if (!ref) return { ok: false, code: 'NOT_IN_ROOM', message: 'Bạn chưa vào phòng.' };
    const record = this.rooms.get(ref.code);
    if (!record) return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Phòng không tồn tại.' };

    const slot = record.players[ref.seat];
    if (!slot) return { ok: false, code: 'NOT_IN_ROOM', message: 'Người chơi không tồn tại.' };

    slot.wantsRematch = true;
    record.updatedAt = this.nowFn();

    const bothReady =
      record.players[0] !== null &&
      record.players[1] !== null &&
      record.players[0].wantsRematch &&
      record.players[1].wantsRematch;

    if (bothReady) {
      record.startingPlayer = record.startingPlayer === 0 ? 1 : 0;
      record.state = createInitialGameState(record.state.rules, record.startingPlayer);
      record.status = 'playing';
      record.turnDeadlineMs = this.nowFn() + record.turnDurationMs;
      record.lastMoveSeq += 1;
      record.players[0]!.wantsRematch = false;
      record.players[1]!.wantsRematch = false;
    }

    return { ok: true, room: this.toSnapshot(record), restarted: bothReady };
  }

  markDisconnected(token: string): RoomSnapshot | null {
    this.removeFromQueue(token);
    const ref = this.tokenToRoom.get(token);
    if (!ref) return null;
    const record = this.rooms.get(ref.code);
    if (!record) return null;
    const slot = record.players[ref.seat];
    if (!slot) return null;

    slot.connected = false;
    slot.disconnectedAt = this.nowFn();
    record.updatedAt = this.nowFn();
    return this.toSnapshot(record);
  }

  leaveRoom(token: string): { code: string; room: RoomSnapshot | null } | null {
    this.removeFromQueue(token);
    const ref = this.tokenToRoom.get(token);
    if (!ref) return null;
    this.tokenToRoom.delete(token);

    const record = this.rooms.get(ref.code);
    if (!record) return null;

    record.players[ref.seat] = null;
    const remaining = record.players.some((p) => p !== null);
    if (!remaining) {
      this.rooms.delete(ref.code);
      return { code: ref.code, room: null };
    }

    record.status = 'waiting';
    record.turnDeadlineMs = null;
    record.updatedAt = this.nowFn();
    return { code: ref.code, room: this.toSnapshot(record) };
  }

  /**
   * Checks active rooms for turn timeouts and auto-plays a safe move if time expired.
   * Also sweeps abandoned disconnected rooms.
   */
  tick(): RoomEvent[] {
    const now = this.nowFn();
    const events: RoomEvent[] = [];

    for (const [code, record] of this.rooms.entries()) {
      // Auto-play on turn timeout
      if (
        record.status === 'playing' &&
        record.turnDeadlineMs !== null &&
        now >= record.turnDeadlineMs
      ) {
        const activeSlot = record.players[record.state.turn];
        const valid = getValidMoves(record.state, record.state.turn);
        if (activeSlot && valid.length > 0) {
          const picked = valid[0];
          const res = this.submitMove(activeSlot.token, picked.pitIndex, picked.dir);
          if (res.ok) {
            events.push({
              targetRoom: code,
              message: {
                type: 'move:applied',
                seq: res.seq,
                pitIndex: picked.pitIndex,
                dir: picked.dir,
                steps: res.steps,
                summary: res.summary,
                room: res.room,
              },
            });
          }
        }
      }

      // Sweep rooms where all players have been disconnected longer than grace window
      const allGone = record.players.every(
        (p) => p === null || (!p.connected && p.disconnectedAt !== null && now - p.disconnectedAt > RECONNECT_GRACE_MS),
      );
      if (allGone || now - record.updatedAt > 1000 * 60 * 60) {
        for (const p of record.players) {
          if (p) this.tokenToRoom.delete(p.token);
        }
        this.rooms.delete(code);
      }
    }

    return events;
  }
}
