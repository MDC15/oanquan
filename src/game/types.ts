export type PlayerId = 0 | 1;

/** Counter-clockwise = 1, Clockwise = -1 */
export type MoveDirection = 1 | -1;

export type GameMode = 'ai' | 'local' | 'online';

export type AiDifficulty = 'easy' | 'medium' | 'hard';

export type BoardThemeId = 'rosewood' | 'lacquer' | 'jade';

export type Language = 'vi' | 'en';

export type AppScreen = 'title' | 'playing' | 'paused' | 'gameover';

export interface PitState {
  dan: number;
  hasQuan: boolean;
}

export interface RuleOptions {
  /** If false, a Mandarin (Quan) pit with < 5 dân accompanying it cannot be captured ("Chống Quan non"). */
  allowQuanNon: boolean;
  /** Value of a single Mandarin (Quan) stone. Classic Vietnamese rule uses 10. */
  quanValue: number;
}

export interface PlayerStats {
  quanCaptured: number;
  danCaptured: number;
  bestCombo: number;
  maxSingleCapture: number;
  reseeds: number;
  movesPlayed: number;
}

export interface GameState {
  /**
   * 12-pit ring ordered counter-clockwise:
   * - 0..4: Player 0's small pits (left to right from P0 view)
   * - 5: Right Mandarin (Quan Phải)
   * - 6..10: Player 1's small pits (right to left from P0 view; 10 is opposite 0)
   * - 11: Left Mandarin (Quan Trái)
   */
  pits: PitState[];
  scores: [number, number];
  /** Borrowed pebbles owed at final tally (when player re-seeded with < 5 stones). */
  debts: [number, number];
  turn: PlayerId;
  turnNumber: number;
  phase: 'playing' | 'gameover';
  winner: PlayerId | 'draw' | null;
  winReason?: 'normal' | 'forfeit' | 'disconnect';
  rules: RuleOptions;
  stats: [PlayerStats, PlayerStats];
}

export interface MoveRequest {
  pitIndex: number;
  dir: MoveDirection;
}

export type MoveStep =
  | {
      type: 'pickup';
      pitIndex: number;
      player: PlayerId;
      count: number;
      reason: 'start' | 'chain';
    }
  | {
      type: 'drop';
      fromPit: number;
      toPit: number;
      player: PlayerId;
      remaining: number;
      resultingDan: number;
    }
  | {
      type: 'capture';
      emptyPit: number;
      capturePit: number;
      player: PlayerId;
      danTaken: number;
      quanTaken: boolean;
      points: number;
      comboIndex: number;
    }
  | {
      type: 'reseed';
      player: PlayerId;
      borrowed: number;
      targetPits: number[];
    }
  | {
      type: 'sweep';
      player: PlayerId;
      pitIndex: number;
      danTaken: number;
    }
  | {
      type: 'gameover';
      winner: PlayerId | 'draw';
      finalScores: [number, number];
    };

export interface MoveSummary {
  player: PlayerId;
  pitIndex: number;
  dir: MoveDirection;
  pointsCaptured: number;
  danCaptured: number;
  quanCaptured: number;
  comboCount: number;
  endedGame: boolean;
  reseededPlayer: PlayerId | null;
}

export interface MoveResult {
  nextState: GameState;
  steps: MoveStep[];
  summary: MoveSummary;
}

export interface MovePreview {
  pitIndex: number;
  dir: MoveDirection;
  pathPits: number[];
  firstLandingPit: number;
  capturePits: number[];
  outcome: 'chain' | 'capture' | 'stop';
  estimatedCapture: number;
  willCaptureQuan: boolean;
}

export interface ReactionItem {
  id: string;
  labelVi: string;
  labelEn: string;
  kind: 'clap' | 'fire' | 'wait' | 'laugh' | 'sweat' | 'bow';
}

export const REACTIONS: ReactionItem[] = [
  { id: 'hay', labelVi: 'Hay lắm!', labelEn: 'Nice move!', kind: 'clap' },
  { id: 'an', labelVi: 'Đỉnh quá!', labelEn: 'So slick!', kind: 'fire' },
  { id: 'khoan', labelVi: 'Khoan đã!', labelEn: 'Hold on!', kind: 'wait' },
  { id: 'haha', labelVi: 'Hì hì!', labelEn: 'Hehe!', kind: 'laugh' },
  { id: 'cang', labelVi: 'Căng rồi!', labelEn: 'So tense!', kind: 'sweat' },
  { id: 'kinh', labelVi: 'Bái phục!', labelEn: 'Respect!', kind: 'bow' },
];
