import type {
  GameState,
  MoveDirection,
  MoveStep,
  MoveSummary,
  PlayerId,
  RuleOptions,
} from './types';

export interface OnlinePlayerInfo {
  id: string;
  name: string;
  seat: PlayerId;
  connected: boolean;
  wantsRematch: boolean;
}

export interface RoomSnapshot {
  code: string;
  status: 'waiting' | 'playing' | 'gameover';
  players: OnlinePlayerInfo[];
  state: GameState;
  turnDeadlineMs: number | null;
  turnDurationMs: number;
  lastMoveSeq: number;
}

export type ClientToServerMessage =
  | { type: 'room:create'; name: string; rules?: Partial<RuleOptions> }
  | { type: 'room:join'; code: string; name: string; token?: string }
  | { type: 'room:quickmatch'; name: string; rules?: Partial<RuleOptions> }
  | { type: 'room:leave' }
  | { type: 'move:submit'; pitIndex: number; dir: MoveDirection; clientMoveSeq?: number }
  | { type: 'pit:hover'; pitIndex: number | null; dir?: MoveDirection | null }
  | { type: 'reaction:send'; reactionId: string }
  | { type: 'rematch:vote' }
  | { type: 'ping'; t: number };

export type ServerToClientMessage =
  | { type: 'error'; code: string; message: string }
  | { type: 'queue:waiting'; position: number }
  | { type: 'queue:cancelled' }
  | { type: 'room:joined'; room: RoomSnapshot; seat: PlayerId; token: string }
  | { type: 'room:updated'; room: RoomSnapshot }
  | { type: 'room:left' }
  | {
      type: 'move:applied';
      seq: number;
      pitIndex: number;
      dir: MoveDirection;
      steps: MoveStep[];
      summary: MoveSummary;
      room: RoomSnapshot;
    }
  | {
      type: 'opponent:hover';
      seat: PlayerId;
      pitIndex: number | null;
      dir: MoveDirection | null;
    }
  | {
      type: 'reaction:received';
      seat: PlayerId;
      reactionId: string;
      atMs: number;
    }
  | { type: 'pong'; t: number };
