import type {
  GameState,
  MoveDirection,
  MovePreview,
  MoveRequest,
  MoveResult,
  MoveStep,
  PitState,
  PlayerId,
  PlayerStats,
  RuleOptions,
} from './types';

export const TOTAL_PITS = 12;
export const RIGHT_QUAN = 5;
export const LEFT_QUAN = 11;

export const DEFAULT_RULES: RuleOptions = {
  allowQuanNon: true,
  quanValue: 10,
};

export function createEmptyStats(): PlayerStats {
  return {
    quanCaptured: 0,
    danCaptured: 0,
    bestCombo: 0,
    maxSingleCapture: 0,
    reseeds: 0,
    movesPlayed: 0,
  };
}

export function isQuanPit(pitIndex: number): boolean {
  return pitIndex === RIGHT_QUAN || pitIndex === LEFT_QUAN;
}

export function getPlayerRow(player: PlayerId): number[] {
  return player === 0 ? [0, 1, 2, 3, 4] : [6, 7, 8, 9, 10];
}

export function isPitOwnedBy(pitIndex: number, player: PlayerId): boolean {
  if (player === 0) return pitIndex >= 0 && pitIndex <= 4;
  return pitIndex >= 6 && pitIndex <= 10;
}

export function stepPit(pitIndex: number, dir: MoveDirection): number {
  return (pitIndex + dir + TOTAL_PITS) % TOTAL_PITS;
}

export function pitStoneCount(pit: PitState): number {
  return pit.dan + (pit.hasQuan ? 1 : 0);
}

export function pitPointValue(pit: PitState, rules: RuleOptions): number {
  return pit.dan + (pit.hasQuan ? rules.quanValue : 0);
}

export function isPitEmpty(pit: PitState): boolean {
  return pit.dan === 0 && !pit.hasQuan;
}

export function rowTotalDan(state: GameState, player: PlayerId): number {
  return getPlayerRow(player).reduce((sum, idx) => sum + state.pits[idx].dan, 0);
}

export function isBothQuanEmpty(state: GameState): boolean {
  return isPitEmpty(state.pits[RIGHT_QUAN]) && isPitEmpty(state.pits[LEFT_QUAN]);
}

export function createInitialGameState(
  rulesInput?: Partial<RuleOptions>,
  startingPlayer: PlayerId = 0,
): GameState {
  const rules: RuleOptions = {
    allowQuanNon: rulesInput?.allowQuanNon ?? DEFAULT_RULES.allowQuanNon,
    quanValue: rulesInput?.quanValue ?? DEFAULT_RULES.quanValue,
  };

  const pits: PitState[] = Array.from({ length: TOTAL_PITS }, (_, i) =>
    isQuanPit(i) ? { dan: 0, hasQuan: true } : { dan: 5, hasQuan: false },
  );

  return {
    pits,
    scores: [0, 0],
    debts: [0, 0],
    turn: startingPlayer,
    turnNumber: 1,
    phase: 'playing',
    winner: null,
    rules,
    stats: [createEmptyStats(), createEmptyStats()],
  };
}

export function cloneGameState(state: GameState): GameState {
  return {
    pits: state.pits.map((p) => ({ dan: p.dan, hasQuan: p.hasQuan })),
    scores: [state.scores[0], state.scores[1]],
    debts: [state.debts[0], state.debts[1]],
    turn: state.turn,
    turnNumber: state.turnNumber,
    phase: state.phase,
    winner: state.winner,
    rules: { ...state.rules },
    stats: [{ ...state.stats[0] }, { ...state.stats[1] }],
  };
}

export function getValidPits(state: GameState, player: PlayerId = state.turn): number[] {
  if (state.phase !== 'playing') return [];
  return getPlayerRow(player).filter((idx) => state.pits[idx].dan > 0);
}

export function getValidMoves(state: GameState, player: PlayerId = state.turn): MoveRequest[] {
  const pits = getValidPits(state, player);
  const moves: MoveRequest[] = [];
  for (const pitIndex of pits) {
    moves.push({ pitIndex, dir: 1 });
    moves.push({ pitIndex, dir: -1 });
  }
  return moves;
}

export function canExecuteMove(
  state: GameState,
  pitIndex: number,
  dir: MoveDirection,
  player: PlayerId = state.turn,
): boolean {
  if (state.phase !== 'playing') return false;
  if (state.turn !== player) return false;
  if (dir !== 1 && dir !== -1) return false;
  if (!Number.isInteger(pitIndex) || !isPitOwnedBy(pitIndex, player)) return false;
  return state.pits[pitIndex].dan > 0;
}

/**
 * Helper: convert a visual screen left/right choice into ring direction (1 or -1)
 * relative to the active player's seat.
 * - For Player 0 (bottom row, 0..4 left->right): right = +1, left = -1
 * - For Player 1 (top row, 10..6 left->right from P0 perspective; or if camera flips for P1,
 *   seat-local right is still +1? Let's keep both explicit helpers.)
 */
export function screenHorizontalToDir(
  side: 'left' | 'right',
  viewerSeat: PlayerId,
  pitIndex: number,
): MoveDirection {
  const pitOnBottomFromViewer =
    (viewerSeat === 0 && pitIndex >= 0 && pitIndex <= 4) ||
    (viewerSeat === 1 && pitIndex >= 6 && pitIndex <= 10);

  if (pitOnBottomFromViewer) {
    return side === 'right' ? 1 : -1;
  }
  // Top row from viewer's perspective runs right->left as index increases
  return side === 'right' ? -1 : 1;
}

/** Compute effective final score after settling any borrowed pebbles from re-seeding. */
export function settleDebts(state: GameState): [number, number] {
  let s0 = state.scores[0];
  let s1 = state.scores[1];
  if (state.debts[0] > 0) {
    s0 -= state.debts[0];
    s1 += state.debts[0];
  }
  if (state.debts[1] > 0) {
    s1 -= state.debts[1];
    s0 += state.debts[1];
  }
  return [s0, s1];
}

function finalizeGame(state: GameState, steps: MoveStep[]): PlayerId | 'draw' {
  // Sweep remaining dân stones on each side to its owner
  for (const p of [0, 1] as PlayerId[]) {
    for (const idx of getPlayerRow(p)) {
      const remaining = state.pits[idx].dan;
      if (remaining > 0) {
        state.pits[idx].dan = 0;
        state.scores[p] += remaining;
        steps.push({
          type: 'sweep',
          player: p,
          pitIndex: idx,
          danTaken: remaining,
        });
      }
    }
  }

  const finalScores = settleDebts(state);
  state.scores = finalScores;
  state.debts = [0, 0];
  state.phase = 'gameover';

  let winner: PlayerId | 'draw' = 'draw';
  if (finalScores[0] > finalScores[1]) winner = 0;
  else if (finalScores[1] > finalScores[0]) winner = 1;
  state.winner = winner;

  steps.push({
    type: 'gameover',
    winner,
    finalScores: [finalScores[0], finalScores[1]],
  });

  return winner;
}

function applyReseedIfNeeded(state: GameState, player: PlayerId, steps: MoveStep[]): boolean {
  if (rowTotalDan(state, player) > 0) return false;

  const opponent: PlayerId = player === 0 ? 1 : 0;
  let borrowed = 0;
  const available = Math.max(0, state.scores[player]);
  const useOwn = Math.min(5, available);
  state.scores[player] -= useOwn;

  const needed = 5 - useOwn;
  if (needed > 0) {
    const oppAvailable = Math.max(0, state.scores[opponent]);
    borrowed = Math.min(needed, oppAvailable);
    state.scores[opponent] -= borrowed;
    state.debts[player] += borrowed;
  }

  const totalToPlace = useOwn + borrowed;
  if (totalToPlace === 0) {
    // Cannot re-seed even 1 stone -> let caller end the game cleanly via sweep
    return false;
  }

  const row = getPlayerRow(player);
  const placedPits: number[] = [];
  for (let i = 0; i < totalToPlace; i++) {
    const idx = row[i];
    state.pits[idx].dan += 1;
    placedPits.push(idx);
  }
  state.stats[player].reseeds += 1;

  steps.push({
    type: 'reseed',
    player,
    borrowed,
    targetPits: placedPits,
  });

  return true;
}

function isCapturablePit(pit: PitState, rules: RuleOptions): boolean {
  if (isPitEmpty(pit)) return false;
  if (!rules.allowQuanNon && pit.hasQuan && pit.dan < 5) {
    return false;
  }
  return true;
}

export function executeMove(
  inputState: GameState,
  pitIndex: number,
  dir: MoveDirection,
): MoveResult {
  if (!canExecuteMove(inputState, pitIndex, dir)) {
    throw new Error(`Invalid move: player=${inputState.turn}, pit=${pitIndex}, dir=${dir}`);
  }

  const state = cloneGameState(inputState);
  const player = state.turn;
  const steps: MoveStep[] = [];

  let totalCaptured = 0;
  let danCaptured = 0;
  let quanCaptured = 0;
  let comboCount = 0;

  let currentPit = pitIndex;
  let isFirstPickup = true;

  // Safety guard against theoretical infinite cycles (standard Ô Ăn Quan always terminates
  // because sowing moves finite stones, yet we cap defensively).
  let safetyCounter = 0;
  const MAX_SOW_LOOPS = 80;

  while (safetyCounter++ < MAX_SOW_LOOPS) {
    const handCount = state.pits[currentPit].dan;
    if (handCount <= 0) break;

    state.pits[currentPit].dan = 0;
    steps.push({
      type: 'pickup',
      pitIndex: currentPit,
      player,
      count: handCount,
      reason: isFirstPickup ? 'start' : 'chain',
    });
    isFirstPickup = false;

    let hand = handCount;
    let cursor = currentPit;
    while (hand > 0) {
      const next = stepPit(cursor, dir);
      state.pits[next].dan += 1;
      hand -= 1;
      steps.push({
        type: 'drop',
        fromPit: currentPit,
        toPit: next,
        player,
        remaining: hand,
        resultingDan: state.pits[next].dan,
      });
      cursor = next;
    }

    const nextPit = stepPit(cursor, dir);
    if (isQuanPit(nextPit)) {
      // Stop when the next pit is a Mandarin (Quan) pit
      break;
    }

    if (!isPitEmpty(state.pits[nextPit])) {
      // Pick up and continue sowing!
      currentPit = nextPit;
      continue;
    }

    // Next pit is empty -> check capture chains!
    let checkEmpty = nextPit;
    while (isPitEmpty(state.pits[checkEmpty])) {
      const capturePit = stepPit(checkEmpty, dir);
      if (!isCapturablePit(state.pits[capturePit], state.rules)) {
        break;
      }

      const pit = state.pits[capturePit];
      const dTaken = pit.dan;
      const qTaken = pit.hasQuan;
      const pts = dTaken + (qTaken ? state.rules.quanValue : 0);

      pit.dan = 0;
      pit.hasQuan = false;

      comboCount += 1;
      totalCaptured += pts;
      danCaptured += dTaken;
      if (qTaken) quanCaptured += 1;
      state.scores[player] += pts;

      steps.push({
        type: 'capture',
        emptyPit: checkEmpty,
        capturePit,
        player,
        danTaken: dTaken,
        quanTaken: qTaken,
        points: pts,
        comboIndex: comboCount,
      });

      checkEmpty = stepPit(capturePit, dir);
    }

    break;
  }

  // Update player stats
  const pStats = state.stats[player];
  pStats.movesPlayed += 1;
  pStats.danCaptured += danCaptured;
  pStats.quanCaptured += quanCaptured;
  if (comboCount > pStats.bestCombo) pStats.bestCombo = comboCount;
  if (totalCaptured > pStats.maxSingleCapture) pStats.maxSingleCapture = totalCaptured;

  // Check endgame or switch turn (+ re-seed if next player's row is empty)
  let endedGame = false;
  let reseededPlayer: PlayerId | null = null;

  if (isBothQuanEmpty(state) || state.turnNumber >= 180) {
    finalizeGame(state, steps);
    endedGame = true;
  } else {
    const nextPlayer: PlayerId = player === 0 ? 1 : 0;
    state.turn = nextPlayer;
    state.turnNumber += 1;

    if (applyReseedIfNeeded(state, nextPlayer, steps)) {
      reseededPlayer = nextPlayer;
    }

    // Double-check if next player still has no valid moves (e.g. if opponent also couldn't provide stones)
    if (rowTotalDan(state, nextPlayer) === 0) {
      finalizeGame(state, steps);
      endedGame = true;
    }
  }

  return {
    nextState: state,
    steps,
    summary: {
      player,
      pitIndex,
      dir,
      pointsCaptured: totalCaptured,
      danCaptured,
      quanCaptured,
      comboCount,
      endedGame,
      reseededPlayer,
    },
  };
}

/**
 * Compute lightweight preview for hover/selection highlight arcs on the 3D board.
 */
export function previewMove(
  state: GameState,
  pitIndex: number,
  dir: MoveDirection,
): MovePreview | null {
  if (!canExecuteMove(state, pitIndex, dir)) return null;

  const count = state.pits[pitIndex].dan;
  const pathPits: number[] = [pitIndex];
  let cursor = pitIndex;
  for (let i = 0; i < count; i++) {
    cursor = stepPit(cursor, dir);
    pathPits.push(cursor);
  }
  const firstLandingPit = cursor;

  // Run full authoritative move simulation to accurately report expected outcome & captures
  const result = executeMove(state, pitIndex, dir);
  const capturePits = result.steps
    .filter((s): s is Extract<MoveStep, { type: 'capture' }> => s.type === 'capture')
    .map((s) => s.capturePit);

  const firstNext = stepPit(firstLandingPit, dir);
  let outcome: 'chain' | 'capture' | 'stop' = 'stop';
  if (result.summary.pointsCaptured > 0) {
    outcome = 'capture';
  } else if (!isQuanPit(firstNext) && !isPitEmpty(state.pits[firstNext])) {
    outcome = 'chain';
  }

  return {
    pitIndex,
    dir,
    pathPits,
    firstLandingPit,
    capturePits,
    outcome,
    estimatedCapture: result.summary.pointsCaptured,
    willCaptureQuan: result.summary.quanCaptured > 0,
  };
}
