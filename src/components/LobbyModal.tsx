import { useState } from 'react';
import { Copy, Check, Users, Zap, ArrowRight, X, Lock, Globe } from 'lucide-react';
import type { Language, RuleOptions } from '../game/types';
import type { PublicRoomSummary, RoomSnapshot } from '../game/netTypes';

interface LobbyModalProps {
  lang: Language;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  rules: RuleOptions;
  onToggleQuanNon: () => void;
  isPrivate: boolean;
  onTogglePrivate: () => void;
  connected: boolean;
  waitingQueue: boolean;
  queueCount: number;
  openRooms: PublicRoomSummary[];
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
  isPrivate,
  onTogglePrivate,
  connected,
  waitingQueue,
  queueCount,
  openRooms,
  activeRoom,
  errorMsg,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onCancelQueueOrLeave,
  onClose,
}: LobbyModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const isVi = lang === 'vi';

  const copyRoomLink = () => {
    if (!activeRoom) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${activeRoom.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const copyRoomCode = () => {
    if (!activeRoom) return;
    navigator.clipboard?.writeText(activeRoom.code).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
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
        className="anim-modal relative max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#d6a64c]/45 p-6 text-[#f7eedc] shadow-[0_24px_60px_rgba(0,0,0,0.65)] short:max-w-2xl short:p-4"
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

        {/* Waiting inside created room */}
        {activeRoom && activeRoom.status === 'waiting' ? (
          <div className="mt-5 space-y-4 text-center short:mt-3 short:space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-[#d8c19e]">
              <span className="inline-flex items-center gap-1 rounded-md border border-[#d6a64c]/30 bg-[#25110b] px-2 py-0.5">
                {activeRoom.isPrivate ? (
                  <>
                    <Lock className="h-3 w-3 text-[#f4cb66]" />
                    {isVi ? 'Riêng tư' : 'Private'}
                  </>
                ) : (
                  <>
                    <Globe className="h-3 w-3 text-[#7ceec3]" />
                    {isVi ? 'Công khai' : 'Public'}
                  </>
                )}
              </span>
              <span className="rounded-md border border-[#d6a64c]/30 bg-[#25110b] px-2 py-0.5">
                {isVi
                  ? activeRoom.state.rules.allowQuanNon
                    ? 'Quan non: Bật'
                    : 'Quan non: Tắt'
                  : activeRoom.state.rules.allowQuanNon
                    ? 'Quan Non: On'
                    : 'Quan Non: Off'}
              </span>
            </div>

            <p className="text-sm text-[#e8d5b2] short:text-xs">
              {activeRoom.isPrivate
                ? isVi
                  ? 'Chia sẻ mã phòng hoặc link mời cho bạn bè:'
                  : 'Share this room code or link with a friend:'
                : isVi
                  ? 'Phòng đang hiện ở sảnh công khai · hoặc gửi mã mời:'
                  : 'Listed publicly in lobby · or share this code:'}
            </p>

            <button
              type="button"
              onClick={copyRoomCode}
              title={isVi ? 'Chép mã phòng' : 'Copy room code'}
              className="mx-auto inline-flex items-center gap-3 rounded-xl border border-[#e6b85c]/60 bg-[#23100a] px-6 py-3 transition-colors hover:border-[#ffe299] short:px-5 short:py-2"
            >
              <span className="font-mono text-3xl font-bold tracking-[0.28em] text-[#ffe18c] short:text-2xl">
                {activeRoom.code}
              </span>
              {copiedCode ? (
                <Check className="h-4 w-4 text-[#7ceec3]" />
              ) : (
                <Copy className="h-4 w-4 text-[#cbb592]" />
              )}
            </button>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={copyRoomLink}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#d9a23e] px-5 py-2 text-sm font-semibold text-[#23100a] transition-colors hover:bg-[#e8b654] short:min-h-[38px] short:px-4 short:text-xs"
              >
                {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedLink
                  ? isVi
                    ? 'Đã chép link!'
                    : 'Copied link!'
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
          <div className="mt-6 space-y-4 text-center short:mt-3 short:space-y-2.5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#e6b85c]/50 bg-[#2c150e] short:h-11 short:w-11">
              <Zap className="h-7 w-7 text-[#f4cb66] short:h-5 short:w-5" />
            </div>
            <div>
              <p className="text-base font-semibold text-[#f8ead0] short:text-sm">
                {isVi ? 'Đang tìm đối thủ...' : 'Finding opponent...'}
              </p>
              <p className="mt-1 text-xs text-[#ceb792] short:mt-0.5 short:text-[11px]">
                {isVi
                  ? queueCount > 1
                    ? `Đang có ${queueCount} người tìm trận · tự động ghép ngay.`
                    : 'Sẽ tự động ghép ngay khi có người chơi khác.'
                  : queueCount > 1
                    ? `${queueCount} players searching · matching now.`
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
          <div className="mt-4 space-y-3.5 short:mt-2.5 short:grid short:grid-cols-[1.15fr_0.95fr] short:items-start short:gap-3.5 short:space-y-0">
            {/* Left column on landscape: Setup + Actions + Join by code */}
            <div className="space-y-3.5 short:space-y-2.5">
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
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#d6a64c]/35 bg-[#1f0f0a] px-3.5 text-sm text-[#f7eedc] placeholder-[#8f795e] short:min-h-[36px] short:px-3 short:text-xs"
                />
              </div>

              {/* Rule + Privacy toggles */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleQuanNon}
                  className="flex min-h-[44px] flex-col items-start justify-center rounded-xl border border-[#d6a64c]/25 bg-[#26120c] px-3 py-1.5 text-left hover:border-[#e6b85c]/50 short:min-h-[38px]"
                >
                  <span className="text-[11px] font-semibold text-[#f1e0c2]">
                    {isVi ? 'Quan non' : 'Quan Non'}
                  </span>
                  <span className="text-[10px] font-medium text-[#f4d382]">
                    {rules.allowQuanNon
                      ? isVi
                        ? 'Bật · Ăn ngay'
                        : 'On · Anytime'
                      : isVi
                        ? 'Tắt · Cần ≥5 dân'
                        : 'Off · Need ≥5'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePrivate}
                  className="flex min-h-[44px] flex-col items-start justify-center rounded-xl border border-[#d6a64c]/25 bg-[#26120c] px-3 py-1.5 text-left hover:border-[#e6b85c]/50 short:min-h-[38px]"
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#f1e0c2]">
                    {isPrivate ? (
                      <Lock className="h-3 w-3 text-[#f4cb66]" />
                    ) : (
                      <Globe className="h-3 w-3 text-[#7ceec3]" />
                    )}
                    {isVi ? 'Chế độ phòng' : 'Room type'}
                  </span>
                  <span className="text-[10px] font-medium text-[#f4d382]">
                    {isPrivate
                      ? isVi
                        ? 'Riêng tư (chỉ mã)'
                        : 'Private (code)'
                      : isVi
                        ? 'Công khai (sảnh)'
                        : 'Public (lobby)'}
                  </span>
                </button>
              </div>

              {/* Primary online actions */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onQuickMatch}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#d9a23e] px-3 py-2 text-sm font-semibold text-[#23100a] transition-colors hover:bg-[#e8b654] short:min-h-[38px] short:text-xs"
                >
                  <Zap className="h-4 w-4" />
                  {isVi ? 'Tìm Nhanh' : 'Quick Match'}
                </button>
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#e6b85c]/55 bg-[#3b1c12] px-3 py-2 text-sm font-semibold text-[#f8e7c5] transition-colors hover:bg-[#4e2619] short:min-h-[38px] short:text-xs"
                >
                  <Users className="h-4 w-4" />
                  {isVi ? 'Tạo Phòng' : 'Create Room'}
                </button>
              </div>

              {/* Join by code */}
              <form
                className="flex gap-2 border-t border-[#d6a64c]/20 pt-3 short:pt-2"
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
                  className="min-h-[42px] flex-1 rounded-xl border border-[#d6a64c]/35 bg-[#1f0f0a] px-3 font-mono text-sm uppercase tracking-widest text-[#ffe18c] placeholder-[#8f795e] short:min-h-[36px] short:text-xs"
                />
                <button
                  type="submit"
                  disabled={joinCode.trim().length < 4}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#5c2b1c] px-4 text-sm font-semibold text-[#f7e7c8] transition-colors hover:bg-[#703624] disabled:opacity-40 short:min-h-[36px] short:text-xs"
                >
                  {isVi ? 'Vào' : 'Join'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            {/* Right column on landscape / bottom section on portrait: Open Public Rooms */}
            <div className="rounded-xl border border-[#d6a64c]/20 bg-[#23100a]/90 p-3 short:p-2.5">
              <div className="flex items-center justify-between gap-2 pb-2">
                <span className="text-xs font-semibold text-[#f4d382]">
                  {isVi ? `Phòng đang mở (${openRooms.length})` : `Open rooms (${openRooms.length})`}
                </span>
                {queueCount > 0 && (
                  <span className="text-[10px] font-medium text-[#7ceec3]">
                    {isVi ? `${queueCount} đang tìm` : `${queueCount} in queue`}
                  </span>
                )}
              </div>

              {openRooms.length === 0 ? (
                <p className="py-3 text-center text-[11px] text-[#9e8666] short:py-6">
                  {isVi
                    ? 'Chưa có phòng công khai nào. Hãy tạo phòng hoặc bấm Tìm Nhanh!'
                    : 'No public rooms yet. Create one or hit Quick Match!'}
                </p>
              ) : (
                <div className="max-h-[150px] space-y-1.5 overflow-y-auto pr-0.5 short:max-h-[175px]">
                  {openRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#d6a64c]/20 bg-[#2e160e] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#f7e9ce]">
                          {r.hostName}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-[#bfa580]">
                          <span className="font-mono text-[#ffe18c]">{r.code}</span>
                          <span>·</span>
                          <span>
                            {r.allowQuanNon
                              ? isVi
                                ? 'Quan non: Bật'
                                : 'Quan Non: On'
                              : isVi
                                ? 'Quan non: Tắt'
                                : 'Quan Non: Off'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJoinRoom(r.code)}
                        className="shrink-0 rounded-lg bg-[#d9a23e] px-3 py-1.5 text-xs font-bold text-[#23100a] transition-colors hover:bg-[#e8b654]"
                      >
                        {isVi ? 'Vào' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
