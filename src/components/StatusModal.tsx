import { RotateCcw, Home, Play } from 'lucide-react';
import type { GameMode, GameState, Language, PlayerId } from '../game/types';
import { QuanStoneIcon } from './ReactionIcons';

interface StatusModalProps {
  kind: 'paused' | 'gameover';
  lang: Language;
  mode: GameMode;
  state: GameState;
  viewerSeat: PlayerId;
  names: [string, string];
  rematchVoted?: boolean;
  opponentWantsRematch?: boolean;
  onResume?: () => void;
  onRestart: () => void;
  onHome: () => void;
}

export function StatusModal({
  kind,
  lang,
  mode,
  state,
  viewerSeat,
  names,
  rematchVoted,
  opponentWantsRematch,
  onResume,
  onRestart,
  onHome,
}: StatusModalProps) {
  const isVi = lang === 'vi';
  const myScore = state.scores[viewerSeat];
  const oppSeat: PlayerId = viewerSeat === 0 ? 1 : 0;
  const oppScore = state.scores[oppSeat];
  const myStats = state.stats[viewerSeat];

  const isWinner = state.winner === viewerSeat;
  const isDraw = state.winner === 'draw';

  let heading = isVi ? 'Tạm Dừng' : 'Paused';
  if (kind === 'gameover') {
    if (isDraw) {
      heading = isVi ? 'Hòa Nhau!' : 'Draw!';
    } else if (mode === 'local') {
      const wName = state.winner === 0 ? names[0] : names[1];
      heading = isVi ? `${wName} Thắng!` : `${wName} Wins!`;
    } else if (isWinner) {
      heading = isVi ? 'Chiến Thắng!' : 'Victory!';
    } else {
      heading = isVi ? 'Thất Bại' : 'Defeat';
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(16, 8, 5, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div
        className="anim-modal w-full max-w-sm rounded-2xl border border-[#e6b85c]/50 p-6 text-center text-[#f7eedc] shadow-[0_24px_60px_rgba(0,0,0,0.7)]"
        style={{ backgroundColor: 'rgba(42, 21, 14, 0.96)' }}
      >
        {kind === 'gameover' && (
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#e6b85c]/45 bg-[#2a140d]">
            <QuanStoneIcon className="h-7 w-7" />
          </div>
        )}

        <h2
          className="text-3xl font-bold tracking-tight text-[#f6d584]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {heading}
        </h2>

        {kind === 'gameover' && (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#d6a64c]/25 bg-[#23110b] p-4">
              <div>
                <div className="truncate text-xs text-[#cbb592]">{names[viewerSeat]}</div>
                <div className="mt-1 text-3xl font-bold tabular-nums text-[#ffe294]">
                  {Math.round(myScore)}
                </div>
              </div>
              <div className="border-l border-[#d6a64c]/20">
                <div className="truncate text-xs text-[#cbb592]">{names[oppSeat]}</div>
                <div className="mt-1 text-3xl font-bold tabular-nums text-[#e6d5b8]">
                  {Math.round(oppScore)}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-[#2b150e] py-2 px-1">
                <div className="text-[11px] text-[#bfa782]">{isVi ? 'Ăn Quan' : 'Quan'}</div>
                <div className="text-lg font-bold tabular-nums text-[#f5d07a]">
                  {myStats.quanCaptured}
                </div>
              </div>
              <div className="rounded-lg bg-[#2b150e] py-2 px-1">
                <div className="text-[11px] text-[#bfa782]">{isVi ? 'Liên hoàn' : 'Best Chain'}</div>
                <div className="text-lg font-bold tabular-nums text-[#f5d07a]">
                  {Math.max(0, myStats.bestCombo)}
                </div>
              </div>
              <div className="rounded-lg bg-[#2b150e] py-2 px-1">
                <div className="text-[11px] text-[#bfa782]">{isVi ? 'Lượt đi' : 'Moves'}</div>
                <div className="text-lg font-bold tabular-nums text-[#f5d07a]">
                  {myStats.movesPlayed}
                </div>
              </div>
            </div>

            {(state.stats[0].reseeds > 0 || state.stats[1].reseeds > 0) && (
              <p className="mt-3 rounded-lg border border-[#6cf2c2]/25 bg-[#1b2e26] px-3 py-1.5 text-[11px] text-[#a5edd1]">
                {isVi
                  ? `Rải quân (+5): ${names[viewerSeat]} ${myStats.reseeds} lần · ${names[oppSeat]} ${state.stats[oppSeat].reseeds} lần (đã tính đủ 70 điểm).`
                  : `Re-seeds: ${names[viewerSeat]} ${myStats.reseeds} · ${names[oppSeat]} ${state.stats[oppSeat].reseeds} (all 70 pts settled).`}
              </p>
            )}

            {mode === 'online' && opponentWantsRematch && !rematchVoted && (
              <p className="mt-3 text-xs font-medium text-[#7fe6bc]">
                {isVi ? 'Đối thủ muốn đấu lại!' : 'Opponent wants a rematch!'}
              </p>
            )}
          </>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {kind === 'paused' && onResume && (
            <button
              type="button"
              onClick={onResume}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#d9a23e] px-5 text-sm font-semibold text-[#23100a] transition-colors hover:bg-[#e8b654]"
            >
              <Play className="h-4 w-4" />
              {isVi ? 'Tiếp tục' : 'Resume'}
            </button>
          )}

          <button
            type="button"
            data-start="true"
            onClick={onRestart}
            disabled={kind === 'gameover' && mode === 'online' && rematchVoted}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors ${
              kind === 'gameover'
                ? 'bg-[#d9a23e] text-[#23100a] hover:bg-[#e8b654] disabled:opacity-60'
                : 'border border-[#e6b85c]/45 bg-[#3a1d13] text-[#f7e7c8] hover:bg-[#4e271a]'
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            {kind === 'gameover' && mode === 'online'
              ? rematchVoted
                ? isVi
                  ? 'Đang chờ đối thủ...'
                  : 'Waiting for opponent...'
                : isVi
                  ? 'Đấu lại'
                  : 'Rematch'
              : isVi
                ? 'Chơi lại'
                : 'Play Again'}
          </button>

          <button
            type="button"
            onClick={onHome}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#d6a64c]/30 px-5 text-sm font-medium text-[#e4d2b4] transition-colors hover:bg-white/10"
          >
            <Home className="h-4 w-4" />
            {isVi ? 'Về màn chính' : 'Title Screen'}
          </button>
        </div>
      </div>
    </div>
  );
}
