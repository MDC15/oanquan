import { useEffect, useState } from 'react';
import { Dices, Check, X } from 'lucide-react';
import {
  RPS_CHOICES,
  getRpsLabel,
  type RpsChoice,
  type RpsSnapshot,
} from '../game/rps';
import type { GameMode, Language, PlayerId } from '../game/types';

function RpsHandSvg({ choice, className = 'h-12 w-12' }: { choice: RpsChoice; className?: string }) {
  if (choice === 'rock') {
    // Stylized fist (Búa)
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
        <circle cx="32" cy="32" r="28" fill="rgba(230, 184, 92, 0.14)" stroke="currentColor" strokeWidth="2.5" />
        <path
          d="M19 32c0-5 3.5-8 8-8h10c4.5 0 8 3 8 8v6c0 6-4.5 11-11 11h-4c-6.5 0-11-5-11-11v-6Z"
          fill="#f2dfb8"
          stroke="#2a140c"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M23 24v7M29 22v9M35 22v9M41 25v6" stroke="#2a140c" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M19 33h14c2.8 0 5 1.8 5 4.2 0 2.4-2.2 4.3-5 4.3h-6" stroke="#8a5228" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (choice === 'paper') {
    // Open palm (Bao)
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
        <circle cx="32" cy="32" r="28" fill="rgba(124, 238, 195, 0.14)" stroke="currentColor" strokeWidth="2.5" />
        <path
          d="M21 34V22a2.5 2.5 0 0 1 5 0v9m0-12a2.5 2.5 0 0 1 5 0v12m0-13a2.5 2.5 0 0 1 5 0v13m0-10a2.5 2.5 0 0 1 5 0v16c0 7-5 12-11.5 12S18 45 18 38v-7a2.5 2.5 0 0 1 3-2.4"
          fill="#e7f5ee"
          stroke="#1f332b"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M23 39c3 2.5 9 2.5 12 0" stroke="#3c7d66" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  // Scissors (Kéo)
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="28" fill="rgba(255, 138, 96, 0.14)" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M26 36 19 19a3 3 0 0 1 5.6-2.2L31 32m2 0 6.4-15.2A3 3 0 0 1 45 19l-7 17"
        stroke="#ffe3d1"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M26 36 19 19a3 3 0 0 1 5.6-2.2L31 32m2 0 6.4-15.2A3 3 0 0 1 45 19l-7 17"
        stroke="#36180f"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M20 35c0-2.5 2-4 5-4h14c3 0 5 1.5 5 4v5c0 5.5-4.5 10-10 10h-4c-5.5 0-10-4.5-10-10v-5Z"
        fill="#ffd7be"
        stroke="#36180f"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M27 38h10" stroke="#9e4d2e" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export interface LocalRpsView {
  round: number;
  phase: 'choosing' | 'shaking' | 'reveal' | 'done';
  activeSeat: PlayerId; // used in local 2-player secret pick turn
  picked: [boolean, boolean];
  myChoice: RpsChoice | null;
  lastResult: {
    round: number;
    choices: [RpsChoice, RpsChoice];
    winner: PlayerId | 'draw';
  } | null;
  shakeBeat: number;
}

interface RpsModalProps {
  lang: Language;
  mode: GameMode;
  viewerSeat: PlayerId;
  names: [string, string];
  localState?: LocalRpsView;
  onlineRps?: RpsSnapshot | null;
  onlineMyPicked?: boolean;
  onPick: (choice: RpsChoice) => void;
  onQuickRandom?: () => void;
  onSkip?: () => void;
  onCancel?: () => void;
}

export function RpsModal({
  lang,
  mode,
  viewerSeat,
  names,
  localState,
  onlineRps,
  onlineMyPicked = false,
  onPick,
  onQuickRandom,
  onSkip,
  onCancel,
}: RpsModalProps) {
  const isVi = lang === 'vi';
  const oppSeat: PlayerId = viewerSeat === 0 ? 1 : 0;

  const isOnline = mode === 'online';
  const round = isOnline ? (onlineRps?.round ?? 1) : (localState?.round ?? 1);
  const phase = isOnline ? (onlineRps?.phase ?? 'choosing') : (localState?.phase ?? 'choosing');
  const lastResult = isOnline ? (onlineRps?.lastResult ?? null) : (localState?.lastResult ?? null);
  const picked = isOnline ? (onlineRps?.picked ?? [false, false]) : (localState?.picked ?? [false, false]);

  const [countdownSec, setCountdownSec] = useState<number>(12);

  useEffect(() => {
    if (!isOnline || !onlineRps?.deadlineMs) return;
    const tick = () => {
      const rem = Math.max(0, onlineRps.deadlineMs! - Date.now());
      setCountdownSec(Math.ceil(rem / 1000));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [isOnline, onlineRps?.deadlineMs]);

  const showResult = (phase === 'reveal' || phase === 'done') && lastResult !== null;
  const isShaking = phase === 'shaking';
  const canPick =
    phase === 'choosing' &&
    (isOnline ? !onlineMyPicked : mode === 'local' ? true : !picked[0]);

  const myRevealedChoice = showResult ? lastResult.choices[viewerSeat] : null;
  const oppRevealedChoice = showResult ? lastResult.choices[oppSeat] : null;

  const winnerSeat = showResult && lastResult.winner !== 'draw' ? lastResult.winner : null;
  const iWon = winnerSeat === viewerSeat;
  const isDraw = showResult && lastResult.winner === 'draw';

  const beatText =
    localState?.shakeBeat === 1
      ? isVi
        ? 'Oẳn...'
        : 'Rock...'
      : localState?.shakeBeat === 2
        ? isVi
          ? 'Tù...'
          : 'Paper...'
        : isVi
          ? 'Xì!'
          : 'Scissors!';

  let statusText = '';
  if (isShaking) {
    statusText = beatText;
  } else if (isDraw) {
    statusText = isVi ? 'Hòa rồi! Chơi lại vòng mới!' : 'Draw! Going again!';
  } else if (winnerSeat !== null) {
    if (mode === 'local') {
      statusText = isVi
        ? `${names[winnerSeat]} thắng · đi trước!`
        : `${names[winnerSeat]} wins · goes first!`;
    } else if (iWon) {
      statusText = isVi ? 'Bạn thắng · đi trước!' : 'You win · you go first!';
    } else {
      statusText = isVi
        ? `${names[oppSeat]} thắng · đi trước!`
        : `${names[oppSeat]} wins · goes first!`;
    }
  } else if (isOnline && onlineMyPicked) {
    statusText = isVi
      ? `Đã khóa! Chờ ${names[oppSeat]}...`
      : `Locked! Waiting for ${names[oppSeat]}...`;
  } else if (mode === 'local' && localState) {
    statusText = isVi
      ? `${names[localState.activeSeat]} chọn bí mật`
      : `${names[localState.activeSeat]} secret pick`;
  } else {
    statusText = isVi
      ? 'Chọn Kéo · Búa · Bao để giành lượt đầu'
      : 'Pick Rock · Paper · Scissors for first turn';
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 short:p-2"
      style={{ backgroundColor: 'rgba(16, 8, 5, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Oẳn Tù Xì chọn lượt đi trước' : 'Rock Paper Scissors Turn Order'}
    >
      <div
        className="anim-modal relative max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e6b85c]/55 p-5 text-center text-[#f7eedc] shadow-[0_24px_64px_rgba(0,0,0,0.75)] sm:p-6 short:max-w-2xl short:p-3.5"
        style={{ backgroundColor: 'rgba(42, 21, 14, 0.97)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-lg border border-[#d6a64c]/35 bg-[#29140d] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#f3ce73] short:py-0.5 short:text-[10px]">
            {isVi ? `Vòng ${round}` : `Round ${round}`}
          </span>
          <h2
            className="text-2xl font-bold tracking-tight text-[#f6d584] short:text-lg"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isVi ? 'Oẳn Tù Xì' : 'Rock Paper Scissors'}
          </h2>
          {onCancel && !isOnline ? (
            <button
              type="button"
              onClick={onCancel}
              aria-label={isVi ? 'Đóng' : 'Close'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#d6a64c]/30 text-[#d9c4a2] hover:bg-white/10 short:h-7 short:w-7"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex w-12 items-center justify-end font-mono text-xs font-bold tabular-nums text-[#ffe394]">
              {isOnline && phase === 'choosing' ? `${countdownSec}s` : ''}
            </div>
          )}
        </div>

        {/* Main body: stacked on portrait/desktop, compact 2-column on landscape mobile */}
        <div className="mt-5 short:mt-2.5 short:grid short:grid-cols-[1.05fr_1fr] short:items-center short:gap-3">
          {/* Face-off Arena */}
          <div className="grid grid-cols-3 items-center gap-2 rounded-2xl border border-[#d6a64c]/25 bg-[#24110b] px-3 py-5 short:px-2 short:py-2.5">
            {/* Viewer / P1 side */}
            <div className="flex flex-col items-center gap-2 short:gap-1">
              <div
                className={`flex h-20 w-20 items-center justify-center rounded-2xl border-2 transition-colors sm:h-24 sm:w-24 short:h-16 short:w-16 short:rounded-xl ${
                  winnerSeat === viewerSeat
                    ? 'anim-rps-pop border-[#7ceec3] bg-[#1e382e] text-[#7ceec3]'
                    : isDraw
                      ? 'anim-rps-pop border-[#e6b85c] bg-[#3a2515] text-[#ffe190]'
                      : isShaking
                        ? 'anim-rps-shake border-[#e6b85c]/50 bg-[#321911] text-[#f2cf78]'
                        : 'border-[#d6a64c]/35 bg-[#321911] text-[#e6c98e]'
                }`}
              >
                {showResult && myRevealedChoice ? (
                  <RpsHandSvg choice={myRevealedChoice} className="h-14 w-14 sm:h-16 sm:w-16 short:h-11 short:w-11" />
                ) : isShaking ? (
                  <RpsHandSvg choice="rock" className="h-14 w-14 sm:h-16 sm:w-16 short:h-11 short:w-11" />
                ) : picked[viewerSeat] ? (
                  <Check className="h-9 w-9 text-[#7ceec3] short:h-7 short:w-7" />
                ) : (
                  <span className="text-3xl font-bold text-[#7a5b3e] short:text-2xl">?</span>
                )}
              </div>
              <div className="max-w-[100px] truncate text-xs font-semibold text-[#efe0c4] short:text-[11px]">
                {names[viewerSeat]}
              </div>
              <div className="min-h-[16px] text-[11px] font-medium text-[#bfa782] short:text-[10px]">
                {showResult && myRevealedChoice
                  ? getRpsLabel(myRevealedChoice, lang)
                  : picked[viewerSeat]
                    ? isVi
                      ? 'Đã chọn'
                      : 'Ready'
                    : isVi
                      ? 'Đang chọn...'
                      : 'Picking...'}
              </div>
            </div>

            {/* Center VS / Result */}
            <div className="flex flex-col items-center justify-center">
              <span
                className="text-lg font-extrabold tracking-widest text-[#e6b85c] short:text-sm"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {isShaking ? beatText : 'VS'}
              </span>
            </div>

            {/* Opponent / P2 side */}
            <div className="flex flex-col items-center gap-2 short:gap-1">
              <div
                className={`flex h-20 w-20 items-center justify-center rounded-2xl border-2 transition-colors sm:h-24 sm:w-24 short:h-16 short:w-16 short:rounded-xl ${
                  winnerSeat === oppSeat
                    ? 'anim-rps-pop border-[#7ceec3] bg-[#1e382e] text-[#7ceec3]'
                    : isDraw
                      ? 'anim-rps-pop border-[#e6b85c] bg-[#3a2515] text-[#ffe190]'
                      : isShaking
                        ? 'anim-rps-shake border-[#e6b85c]/50 bg-[#321911] text-[#f2cf78]'
                        : 'border-[#d6a64c]/35 bg-[#321911] text-[#e6c98e]'
                }`}
              >
                {showResult && oppRevealedChoice ? (
                  <RpsHandSvg choice={oppRevealedChoice} className="h-14 w-14 sm:h-16 sm:w-16 short:h-11 short:w-11" />
                ) : isShaking ? (
                  <RpsHandSvg choice="rock" className="h-14 w-14 sm:h-16 sm:w-16 short:h-11 short:w-11" />
                ) : picked[oppSeat] ? (
                  <Check className="h-9 w-9 text-[#7ceec3] short:h-7 short:w-7" />
                ) : (
                  <span className="text-3xl font-bold text-[#7a5b3e] short:text-2xl">?</span>
                )}
              </div>
              <div className="max-w-[100px] truncate text-xs font-semibold text-[#efe0c4] short:text-[11px]">
                {names[oppSeat]}
              </div>
              <div className="min-h-[16px] text-[11px] font-medium text-[#bfa782] short:text-[10px]">
                {showResult && oppRevealedChoice
                  ? getRpsLabel(oppRevealedChoice, lang)
                  : picked[oppSeat]
                    ? isVi
                      ? 'Đã chọn'
                      : 'Ready'
                    : isVi
                      ? 'Đang chọn...'
                      : 'Picking...'}
              </div>
            </div>
          </div>

          {/* Right column on landscape: Status + Kéo / Búa / Bao + Helpers */}
          <div className="short:flex short:flex-col short:justify-center">
            <p
              data-testid="rps-status"
              className={`mt-4 text-sm font-bold short:mt-0 short:text-xs ${
                winnerSeat !== null
                  ? 'text-[#7ceec3]'
                  : isDraw
                    ? 'text-[#ffe082]'
                    : 'text-[#f2dfc0]'
              }`}
            >
              {statusText}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2.5 short:mt-2.5 short:gap-2">
              {RPS_CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  data-testid={`rps-${c}`}
                  disabled={!canPick}
                  onClick={() => onPick(c)}
                  className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-xl border border-[#e6b85c]/50 bg-[#351a11] px-2 py-3 text-[#f6e5c3] transition-all hover:border-[#ffe299] hover:bg-[#4c2618] active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 short:min-h-[68px] short:gap-1 short:px-1.5 short:py-2"
                >
                  <RpsHandSvg choice={c} className="h-12 w-12 short:h-9 short:w-9" />
                  <span className="text-xs font-bold short:text-[11px]">{getRpsLabel(c, lang)}</span>
                </button>
              ))}
            </div>

            {!isOnline && phase === 'choosing' && (
              <div className="mt-4 flex items-center justify-center gap-3 short:mt-2.5">
                {onQuickRandom && (
                  <button
                    type="button"
                    data-testid="rps-random"
                    onClick={onQuickRandom}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e6b85c]/45 bg-[#2a140d] px-3.5 text-xs font-semibold text-[#f4d17a] transition-colors hover:bg-[#472416] short:min-h-[32px] short:px-3 short:text-[11px]"
                  >
                    <Dices className="h-4 w-4 short:h-3.5 short:w-3.5" />
                    {isVi ? 'Ngẫu nhiên' : 'Random'}
                  </button>
                )}
                {onSkip && (
                  <button
                    type="button"
                    onClick={onSkip}
                    className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-[#cbb592] transition-colors hover:bg-white/10 hover:text-[#f7ead0] short:min-h-[32px] short:text-[11px]"
                  >
                    {isVi ? 'Bỏ qua' : 'Skip'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
