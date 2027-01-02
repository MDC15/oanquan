import { RotateCcw, Home, Play, Flag, Users } from 'lucide-react';
import type { GameMode, GameState, Language, PlayerId } from '../game/types';
import { QuanStoneIcon } from './ReactionIcons';

interface StatusModalProps {
  kind: 'paused' | 'gameover';
  lang: Language;
  mode: GameMode;
  state: GameState;
  viewerSeat: PlayerId;
  names: [string, string];
  roomCode?: string;
  opponentLeft?: boolean;
  rematchVoted?: boolean;
  opponentWantsRematch?: boolean;
  onResume?: () => void;
  onForfeit?: () => void;
  onFindNewMatch?: () => void;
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
  roomCode,
  opponentLeft,
  rematchVoted,
  opponentWantsRematch,
  onResume,
  onForfeit,
  onFindNewMatch,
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
  const isOnline = mode === 'online';

  let heading = isOnline
    ? isVi
      ? 'Tùy Chọn Trận'
      : 'Match Menu'
    : isVi
      ? 'Tạm Dừng'
      : 'Paused';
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

  let subReason: string | null = null;
  if (kind === 'gameover' && state.winReason === 'forfeit') {
    subReason = isWinner
      ? isVi
        ? 'Đối thủ đã đầu hàng hoặc rời phòng.'
        : 'Opponent forfeited or left the match.'
      : isVi
        ? 'Bạn đã đầu hàng ván này.'
        : 'You forfeited this match.';
  } else if (kind === 'gameover' && state.winReason === 'disconnect') {
    subReason = isWinner
      ? isVi
        ? 'Đối thủ mất kết nối quá lâu.'
        : 'Opponent disconnected and did not return.'
      : isVi
        ? 'Mất kết nối quá lâu.'
        : 'Disconnected too long.';
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 short:p-2"
      style={{ backgroundColor: 'rgba(16, 8, 5, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div
        className="anim-modal max-h-[94dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#e6b85c]/50 p-6 text-center text-[#f7eedc] shadow-[0_24px_60px_rgba(0,0,0,0.7)] short:max-w-lg short:p-4"
        style={{ backgroundColor: 'rgba(42, 21, 14, 0.96)' }}
      >
        {kind === 'gameover' && (
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#e6b85c]/45 bg-[#2a140d] short:mb-1.5 short:h-9 short:w-9">
            <QuanStoneIcon className="h-7 w-7 short:h-5 short:w-5" />
          </div>
        )}

        <h2
          className="text-3xl font-bold tracking-tight text-[#f6d584] short:text-xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {heading}
        </h2>

        {isOnline && roomCode && (
          <div className="mt-1 inline-flex items-center gap-1.5 rounded-md border border-[#d6a64c]/30 bg-[#25110b] px-2.5 py-0.5 text-[11px] font-medium text-[#d8c19e]">
            <span>{isVi ? 'Phòng' : 'Room'}</span>
            <span className="font-mono font-bold tracking-wider text-[#ffe18c]">{roomCode}</span>
          </div>
        )}

        {subReason && (
          <p className="mt-2 text-xs font-medium text-[#f2ce73] short:mt-1 short:text-[11px]">
            {subReason}
          </p>
        )}

        {kind === 'paused' && isOnline && (
          <p className="mt-2 text-xs text-[#cbb592] short:mt-1 short:text-[11px]">
            {isVi
              ? 'Trận online vẫn đang chạy theo thời gian thực.'
              : 'The online match timer continues running in real time.'}
          </p>
        )}

        {kind === 'gameover' && (
          <>
            <div className="mt-5 space-y-3 short:mt-2.5 short:grid short:grid-cols-2 short:items-stretch short:gap-2.5 short:space-y-0">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#d6a64c]/25 bg-[#23110b] p-4 short:items-center short:p-2.5">
                <div>
                  <div className="truncate text-xs text-[#cbb592] short:text-[11px]">{names[viewerSeat]}</div>
                  <div className="mt-1 text-3xl font-bold tabular-nums text-[#ffe294] short:mt-0.5 short:text-2xl">
                    {Math.round(myScore)}
                  </div>
                </div>
                <div className="border-l border-[#d6a64c]/20">
                  <div className="truncate text-xs text-[#cbb592] short:text-[11px]">{names[oppSeat]}</div>
                  <div className="mt-1 text-3xl font-bold tabular-nums text-[#e6d5b8] short:mt-0.5 short:text-2xl">
                    {Math.round(oppScore)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center short:items-stretch">
                <div className="rounded-lg bg-[#2b150e] px-1 py-2 short:flex short:flex-col short:justify-center short:py-1.5">
                  <div className="text-[11px] text-[#bfa782] short:text-[10px]">{isVi ? 'Ăn Quan' : 'Quan'}</div>
                  <div className="text-lg font-bold tabular-nums text-[#f5d07a] short:text-base">
                    {myStats.quanCaptured}
                  </div>
                </div>
                <div className="rounded-lg bg-[#2b150e] px-1 py-2 short:flex short:flex-col short:justify-center short:py-1.5">
                  <div className="text-[11px] text-[#bfa782] short:text-[10px]">{isVi ? 'Liên hoàn' : 'Best Chain'}</div>
                  <div className="text-lg font-bold tabular-nums text-[#f5d07a] short:text-base">
                    {Math.max(0, myStats.bestCombo)}
                  </div>
                </div>
                <div className="rounded-lg bg-[#2b150e] px-1 py-2 short:flex short:flex-col short:justify-center short:py-1.5">
                  <div className="text-[11px] text-[#bfa782] short:text-[10px]">{isVi ? 'Lượt đi' : 'Moves'}</div>
                  <div className="text-lg font-bold tabular-nums text-[#f5d07a] short:text-base">
                    {myStats.movesPlayed}
                  </div>
                </div>
              </div>
            </div>

            {(state.stats[0].reseeds > 0 || state.stats[1].reseeds > 0) && (
              <p className="mt-3 rounded-lg border border-[#6cf2c2]/25 bg-[#1b2e26] px-3 py-1.5 text-[11px] text-[#a5edd1] short:mt-2 short:py-1 short:text-[10px]">
                {isVi
                  ? `Rải quân (+5): ${names[viewerSeat]} ${myStats.reseeds} lần · ${names[oppSeat]} ${state.stats[oppSeat].reseeds} lần (đã tính đủ 70 điểm).`
                  : `Re-seeds: ${names[viewerSeat]} ${myStats.reseeds} · ${names[oppSeat]} ${state.stats[oppSeat].reseeds} (all 70 pts settled).`}
              </p>
            )}

            {isOnline && opponentLeft && (
              <p className="mt-3 text-xs font-medium text-[#e7b49e] short:mt-2 short:text-[11px]">
                {isVi ? 'Đối thủ đã rời phòng.' : 'Opponent has left the room.'}
              </p>
            )}

            {isOnline && !opponentLeft && opponentWantsRematch && !rematchVoted && (
              <p className="mt-3 text-xs font-medium text-[#7fe6bc] short:mt-2 short:text-[11px]">
                {isVi ? 'Đối thủ muốn đấu lại!' : 'Opponent wants a rematch!'}
              </p>
            )}
          </>
        )}

        <div className="mt-6 flex flex-col gap-2.5 short:mt-3 short:flex-row short:gap-2">
          {kind === 'paused' && onResume && (
            <button
              type="button"
              onClick={onResume}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#d9a23e] px-5 text-sm font-semibold text-[#23100a] transition-colors hover:bg-[#e8b654] short:min-h-[40px] short:flex-1 short:px-3 short:text-xs"
            >
              <Play className="h-4 w-4" />
              {isVi ? 'Tiếp tục' : 'Resume'}
            </button>
          )}

          {kind === 'paused' && isOnline && onForfeit ? (
            <button
              type="button"
              onClick={onForfeit}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#e36850]/55 bg-[#4d1a12] px-5 text-sm font-semibold text-[#ffd7ce] transition-colors hover:bg-[#662318] short:min-h-[40px] short:flex-1 short:px-3 short:text-xs"
            >
              <Flag className="h-4 w-4" />
              {isVi ? 'Đầu hàng' : 'Forfeit'}
            </button>
          ) : kind === 'gameover' && isOnline && opponentLeft && onFindNewMatch ? (
            <button
              type="button"
              onClick={onFindNewMatch}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#d9a23e] px-5 text-sm font-semibold text-[#23100a] transition-colors hover:bg-[#e8b654] short:min-h-[40px] short:flex-1 short:px-3 short:text-xs"
            >
              <Users className="h-4 w-4" />
              {isVi ? 'Tìm trận mới' : 'Find New Match'}
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              disabled={kind === 'gameover' && isOnline && (rematchVoted || opponentLeft)}
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors short:min-h-[40px] short:flex-1 short:px-3 short:text-xs ${
                kind === 'gameover'
                  ? 'bg-[#d9a23e] text-[#23100a] hover:bg-[#e8b654] disabled:opacity-60'
                  : 'border border-[#e6b85c]/45 bg-[#3a1d13] text-[#f7e7c8] hover:bg-[#4e271a]'
              }`}
            >
              <RotateCcw className="h-4 w-4" />
              {kind === 'gameover' && isOnline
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
          )}

          <button
            type="button"
            onClick={onHome}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#d6a64c]/30 px-5 text-sm font-medium text-[#e4d2b4] transition-colors hover:bg-white/10 short:min-h-[40px] short:flex-1 short:px-3 short:text-xs"
          >
            <Home className="h-4 w-4" />
            {isVi ? 'Về màn chính' : 'Title Screen'}
          </button>
        </div>
      </div>
    </div>
  );
}
