import {
  executeMove,
  getValidMoves,
  rowTotalDan,
  settleDebts,
} from './rules';
import type { AiDifficulty, GameState, MoveRequest, PlayerId } from './types';

function evaluateBoard(state: GameState, perspective: PlayerId): number {
  const [s0, s1] = settleDebts(state);
  const myScore = perspective === 0 ? s0 : s1;
  const oppScore = perspective === 0 ? s1 : s0;

  if (state.phase === 'gameover') {
    if (state.winner === perspective) return 10000 + (myScore - oppScore);
    if (state.winner === 'draw') return 0;
    return -10000 + (myScore - oppScore);
  }

  const opp: PlayerId = perspective === 0 ? 1 : 0;
  const myDan = rowTotalDan(state, perspective);
  const oppDan = rowTotalDan(state, opp);

  // Value score lead strongly + mild mobility & defensive posture
  let value = (myScore - oppScore) * 10;
  value += (myDan - oppDan) * 0.6;
  if (myDan === 0) value -= 18;
  if (oppDan === 0) value += 18;

  // Mild bonus for having unripened Quan defense (avoid leaving 1 empty pit next to Quan)
  const quanPits = [5, 11];
  for (const q of quanPits) {
    const qPit = state.pits[q];
    if (qPit.hasQuan || qPit.dan > 0) {
      const prev = (q + 11) % 12;
      const next = (q + 1) % 12;
      const threatValue = qPit.dan + (qPit.hasQuan ? state.rules.quanValue : 0);
      if (state.pits[prev].dan === 0) {
        // Opponent could jump across prev if their turn
        value += state.turn === perspective ? 0.5 : -Math.min(4, threatValue * 0.2);
      }
      if (state.pits[next].dan === 0) {
        value += state.turn === perspective ? 0.5 : -Math.min(4, threatValue * 0.2);
      }
    }
  }

  return value;
}

function minimax(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  perspective: PlayerId,
): number {
  if (depth === 0 || state.phase === 'gameover') {
    return evaluateBoard(state, perspective);
  }

  const moves = getValidMoves(state, state.turn);
  if (moves.length === 0) {
    return evaluateBoard(state, perspective);
  }

  const maximizing = state.turn === perspective;
  const evaluated = moves
    .map((m) => ({ m, res: executeMove(state, m.pitIndex, m.dir) }))
    .sort((a, b) => b.res.summary.pointsCaptured - a.res.summary.pointsCaptured);

  if (maximizing) {
    let best = -Infinity;
    for (const item of evaluated) {
      const score = minimax(item.res.nextState, depth - 1, alpha, beta, perspective);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (beta <= alpha) break;
    }
    return best;
  }

  let best = Infinity;
  for (const item of evaluated) {
    const score = minimax(item.res.nextState, depth - 1, alpha, beta, perspective);
    if (score < best) best = score;
    if (score < beta) beta = score;
    if (beta <= alpha) break;
  }
  return best;
}

export function chooseAiMove(
  state: GameState,
  difficulty: AiDifficulty = 'medium',
  rng: () => number = Math.random,
): MoveRequest | null {
  const moves = getValidMoves(state, state.turn);
  if (moves.length === 0) return null;

  const perspective = state.turn;

  if (difficulty === 'easy') {
    // 65% random move, 35% pick best immediate capture
    if (rng() < 0.65) {
      return moves[Math.floor(rng() * moves.length)];
    }
    let bestMove = moves[0];
    let bestPts = -1;
    for (const m of moves) {
      const res = executeMove(state, m.pitIndex, m.dir);
      if (res.summary.pointsCaptured > bestPts) {
        bestPts = res.summary.pointsCaptured;
        bestMove = m;
      }
    }
    return bestMove;
  }

  const depth = difficulty === 'hard' ? 4 : 2;
  let bestScore = -Infinity;
  let bestMoves: MoveRequest[] = [];

  for (const m of moves) {
    const res = executeMove(state, m.pitIndex, m.dir);
    const score =
      minimax(res.nextState, depth - 1, -Infinity, Infinity, perspective) +
      res.summary.pointsCaptured * 0.15;

    if (score > bestScore + 0.01) {
      bestScore = score;
      bestMoves = [m];
    } else if (Math.abs(score - bestScore) <= 0.01) {
      bestMoves.push(m);
    }
  }

  if (bestMoves.length === 0) return moves[0];
  return bestMoves[Math.floor(rng() * bestMoves.length)];
}

export function getHintMove(state: GameState): MoveRequest | null {
  return chooseAiMove(state, 'hard', () => 0);
}
