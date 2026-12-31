import { useState } from 'react';
import { Copy, Check, Users, Zap, ArrowRight, X } from 'lucide-react';
import type { Language, RuleOptions } from '../game/types';
import type { RoomSnapshot } from '../game/netTypes';

interface LobbyModalProps {
  lang: Language;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  rules: RuleOptions;
  onToggleQuanNon: () => void;
  connected: boolean;
  waitingQueue: boolean;
  activeRoom: RoomSnapshot | null;
  errorMsg: string | null;
  onQuickMatch: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onCancelQueueOrLeave: () => void;
  onClose: () => void;
}

export function LobbyModal({
  lang,
  playerName,
  onPlayerNameChange,
  rules,
  onToggleQuanNon,
  connected,
  waitingQueue,
  activeRoom,
  errorMsg,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onCancelQueueOrLeave,
  onClose,
}: LobbyModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const isVi = lang === 'vi';

  const copyRoomLink = () => {
    if (!activeRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${activeRoom.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 short:p-2"
      style={{ backgroundColor: 'rgba(18, 9, 6, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Phòng chơi trực tuyến' : 'Online Multiplayer Lobby'}
    >
      <div
        className="anim-modal relative max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#d6a64c]/45 p-6 text-[#f7eedc] shadow-[0_24px_60px_rgba(0,0,0,0.65)] short:max-w-xl short:p-4"
        style={{ backgroundColor: 'rgba(42, 21, 14, 0.96)' }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={isVi ? 'Đóng' : 'Close'}
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-lg text-[#e7d5b5] hover:bg-white/10 short:right-3 short:top-3 short:h-8 short:w-8"
        >
          <X className="h-5 w-5 short:h-4 short:w-4" />
        </button>

        <h2
          className="pr-9 text-2xl font-bold tracking-tight text-[#f4d382] short:text-xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {isVi ? 'Đấu Trực Tuyến' : 'Online Match'}
        </h2>
        <p className="mt-1 text-xs text-[#d6c2a2] short:mt-0.5 short:text-[11px]">
          {connected
            ? isVi
              ? 'Máy chủ sẵn sàng · Thời gian thực'
              : 'Server ready · Real-time'
            : isVi
              ? 'Đang kết nối máy chủ...'
              : 'Connecting to server...'}
        </p>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-[#e36850]/50 bg-[#5b1d14] px-3 py-2 text-xs text-[#ffd7ce] short:mt-2 short:py-1.5">
            {errorMsg}
          </div>
        )}

        {/* Waiting inside created private room */}
        {activeRoom && activeRoom.status === 'waiting' ? (
          <div className="mt-5 space-y-4 text-center short:mt-3 short:space-y-2.5">
            <p className="text-sm text-[#e8d5b2] short:text-xs">
              {isVi
                ? 'Chia sẻ mã phòng để bạn bè cùng vào bàn:'
                : 'Share this room code with a friend:'}
            </p>
            <div className="mx-auto inline-flex items-center gap-3 rounded-xl border border-[#e6b85c]/60 bg-[#23100a] px-6 py-3 short:px-5 short:py-2">
              <span className="font-mono text-3xl font-bold tracking-[0.28em] text-[#ffe18c] short:text-2xl">
                {activeRoom.code}
              </span>
            </div>
            <div className="flex items-center justify-center gap-3 short:gap-2">
              <button
                type="button"
                onClick={copyRoomLink}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#d9a23e] px-5 py-2 text-sm font-semibold text-[#23100a] transition-colors hover:bg-[#e8b654] short:min-h-[38px] short:px-4 short:text-xs"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied
                  ? isVi
                    ? 'Đã chép link!'
                    : 'Copied!'
                  : isVi
                    ? 'Chép link mời'
                    : 'Copy invite link'}
              </button>
              <button
                type="button"
                onClick={onCancelQueueOrLeave}
                className="min-h-[44px] rounded-xl border border-[#d6a64c]/40 px-4 py-2 text-sm font-medium text-[#f1e1c4] hover:bg-white/10 short:min-h-[38px] short:text-xs"
              >
                {isVi ? 'Rời phòng' : 'Leave'}
              </button>
            </div>
            <p className="text-xs text-[#cbb48f] short:text-[11px]">
              {isVi ? 'Đang đợi đối thủ vào bàn...' : 'Waiting for opponent to join...'}
            </p>
          </div>
        ) : waitingQueue ? (
          <div className="mt-6 space-y-5 text-center short:mt-3 short:space-y-2.5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#e6b85c]/50 bg-[#2c150e] short:h-11 short:w-11">
              <Zap className="h-7 w-7 text-[#f4cb66] short:h-5 short:w-5" />
            </div>
            <div>
              <p className="text-base font-semibold text-[#f8ead0] short:text-sm">
                {isVi ? 'Đang tìm đối thủ...' : 'Finding opponent...'}
              </p>
              <p className="mt-1 text-xs text-[#ceb792] short:mt-0.5 short:text-[11px]">
                {isVi
                  ? 'Sẽ tự động ghép ngay khi có người chơi khác.'
                  : 'Matches automatically as soon as another player joins.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onCancelQueueOrLeave}
              className="min-h-[44px] rounded-xl border border-[#d6a64c]/40 px-6 py-2 text-sm font-medium text-[#f1e1c4] hover:bg-white/10 short:min-h-[38px] short:text-xs"
            >
              {isVi ? 'Hủy tìm' : 'Cancel'}
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4 short:mt-3 short:space-y-2.5">
            <div className="space-y-4 short:grid short:grid-cols-2 short:items-end short:gap-2.5 short:space-y-0">
              {/* Player Name */}
              <div>
                <label
                  htmlFor="oaq-player-name"
                  className="block text-xs font-medium text-[#d8c19e] short:text-[11px]"
                >
                  {isVi ? 'Tên của bạn' : 'Your name'}
                </label>
                <input
                  id="oaq-player-name"
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => onPlayerNameChange(e.target.value)}
                  placeholder={isVi ? 'Ví dụ: Minh Quân' : 'e.g. Alex'}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#d6a64c]/35 bg-[#1f0f0a] px-3.5 text-sm text-[#f7eedc] placeholder-[#8f795e] short:mt-1 short:min-h-[38px] short:px-3 short:text-xs"
                />
              </div>

              {/* Rule toggle */}
              <div className="flex items-center justify-between rounded-xl border border-[#d6a64c]/20 bg-[#26120c] px-3.5 py-2.5 short:min-h-[38px] short:gap-2 short:px-2.5 short:py-1.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#f1e0c2] short:text-[11px]">
                    {isVi ? 'Luật Quan Non' : 'Early Quan Capture'}
                  </p>
                  <p className="truncate text-[11px] text-[#b9a17e] short:text-[10px]">
                    {rules.allowQuanNon
                      ? isVi
                        ? 'Cho phép ăn Quan ngay'
                        : 'Allowed immediately'
                      : isVi
                        ? 'Cần ≥ 5 Dân quanh Quan'
                        : 'Requires ≥ 5 pebbles'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleQuanNon}
                  className="min-h-[36px] shrink-0 rounded-lg border border-[#e6b85c]/45 bg-[#3c1e14] px-3 text-xs font-semibold text-[#f4d382] hover:bg-[#4e2618] short:min-h-[28px] short:px-2.5 short:text-[11px]"
                >
                  {rules.allowQuanNon
                    ? isVi
                      ? 'Bật'
                      : 'On'
                    : isVi
                      ? 'Tắt'
                      : 'Off'}
                </button>
              </div>
            </div>

            {/* Primary online actions */}
            <div className="grid grid-cols-2 gap-3 pt-1 short:gap-2.5 short:pt-0">
              <button
                type="button"
                onClick={onQuickMatch}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#d9a23e] px-4 py-2.5 text-sm font-semibold text-[#23100a] transition-colors hover:bg-[#e8b654] short:min-h-[40px] short:py-1.5 short:text-xs"
              >
                <Zap className="h-4 w-4" />
                {isVi ? 'Tìm Nhanh' : 'Quick Match'}
              </button>
              <button
                type="button"
                onClick={onCreateRoom}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#e6b85c]/55 bg-[#3b1c12] px-4 py-2.5 text-sm font-semibold text-[#f8e7c5] transition-colors hover:bg-[#4e2619] short:min-h-[40px] short:py-1.5 short:text-xs"
              >
                <Users className="h-4 w-4" />
                {isVi ? 'Tạo Phòng' : 'Create Room'}
              </button>
            </div>

            {/* Join by code */}
            <form
              className="flex gap-2 border-t border-[#d6a64c]/20 pt-4 short:pt-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim().length >= 4) {
                  onJoinRoom(joinCode.trim().toUpperCase());
                }
              }}
            >
              <input
                type="text"
                maxLength={4}
                aria-label={isVi ? 'Nhập mã phòng 4 ký tự' : 'Enter 4-character room code'}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={isVi ? 'Mã 4 ký tự' : '4-char code'}
                className="min-h-[44px] flex-1 rounded-xl border border-[#d6a64c]/35 bg-[#1f0f0a] px-3.5 font-mono text-sm uppercase tracking-widest text-[#ffe18c] placeholder-[#8f795e] short:min-h-[38px] short:px-3 short:text-xs"
              />
              <button
                type="submit"
                disabled={joinCode.trim().length < 4}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#5c2b1c] px-4 text-sm font-semibold text-[#f7e7c8] transition-colors hover:bg-[#703624] disabled:opacity-40 short:min-h-[38px] short:text-xs"
              >
                {isVi ? 'Vào' : 'Join'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
