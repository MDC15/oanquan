import { X } from 'lucide-react';
import type { Language } from '../game/types';

interface RulesModalProps {
  lang: Language;
  allowQuanNon: boolean;
  onClose: () => void;
}

export function RulesModal({ lang, allowQuanNon, onClose }: RulesModalProps) {
  const isVi = lang === 'vi';

  const sections = isVi
    ? [
        {
          title: 'Bàn cờ & điểm số',
          body: 'Gồm 10 ô dân (mỗi ô 5 sỏi, 1 điểm/sỏi) và 2 ô Quan ở hai đầu (mỗi Quan 10 điểm). Tổng cộng 70 điểm xuyên suốt ván.',
        },
        {
          title: 'Rải quân & nối tiếp',
          body: 'Chọn 1 ô dân bên mình có sỏi, rải từng viên sang trái hoặc phải. Viên cuối dừng ở ô bên cạnh có sỏi (trừ ô Quan) thì bốc tiếp để rải.',
        },
        {
          title: 'Ăn quân & ăn liên hoàn',
          body: 'Dừng trước 1 ô trống rồi đến ô có sỏi thì ăn toàn bộ sỏi ô đó. Nếu sau ô vừa ăn lại là 1 ô trống + ô có sỏi, bạn tiếp tục ăn liên hoàn.',
        },
        {
          title: 'Luật Quan Non',
          body: allowQuanNon
            ? 'Đang BẬT: có thể ăn ô Quan bất kỳ lúc nào kể cả khi chưa đủ 5 sỏi dân kèm theo.'
            : 'Đang TẮT: chỉ được ăn ô Quan khi có ít nhất 5 sỏi dân kèm theo trong ô Quan đó.',
        },
        {
          title: 'Rải 5 khi hết dân',
          body: 'Đến lượt mà cả 5 ô dân đều trống, bạn lấy 5 sỏi của mình rải vào 5 ô (mỗi ô 1 viên). Thiếu sỏi sẽ mượn đối thủ và trả lại khi tổng kết.',
        },
        {
          title: 'Hết quan tàn dân',
          body: 'Khi cả 2 ô Quan đều trống (hoặc không còn sỏi để rải), ai còn sỏi bên hàng mình sẽ thu về. Bên nhiều điểm hơn thắng.',
        },
      ]
    : [
        {
          title: 'Board & scoring',
          body: '10 dân pits (5 pebbles each, 1 pt each) and 2 Quan end pits (10 pts each) for 70 total points.',
        },
        {
          title: 'Sowing & chaining',
          body: 'Pick any non-empty pit on your row and sow one stone per pit left or right. If the next pit after your last drop has stones (and is not a Quan), scoop it and keep sowing.',
        },
        {
          title: 'Captures & combos',
          body: 'When your last stone stops before one empty pit followed by a non-empty pit, capture it. Repeat for consecutive empty-plus-filled pairs.',
        },
        {
          title: 'Quan Non rule',
          body: allowQuanNon
            ? 'ON: Quan pits may be captured at any time, even with fewer than 5 accompanying dân stones.'
            : 'OFF: A Quan pit may only be captured once it holds at least 5 dân stones alongside the Quan.',
        },
        {
          title: 'Re-seeding (+5)',
          body: 'If your 5 pits are all empty on your turn, spend 5 captured stones (1 per pit) to continue. If short, borrow from your opponent and settle at game end.',
        },
        {
          title: 'Endgame sweep',
          body: 'When both Quan pits are completely empty (or no stones remain to re-seed), each side sweeps its own remaining row stones. Highest score wins.',
        },
      ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 short:p-2"
      style={{ backgroundColor: 'rgba(16, 8, 5, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Luật chơi Ô Ăn Quan' : 'Ô Ăn Quan Rules'}
      onClick={onClose}
    >
      <div
        className="anim-modal relative max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#e6b85c]/50 p-5 text-[#f7eedc] shadow-[0_24px_60px_rgba(0,0,0,0.72)] sm:p-6 short:max-w-3xl short:p-3.5"
        style={{ backgroundColor: 'rgba(42, 21, 14, 0.97)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#d6a64c]/25 pb-3 short:pb-2">
          <h2
            className="text-2xl font-bold tracking-tight text-[#f6d584] short:text-lg"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isVi ? 'Luật Chơi Ô Ăn Quan' : 'How to Play'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#d6a64c]/35 text-[#e8d5b5] transition-colors hover:bg-white/10 short:h-8 short:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid gap-2.5 text-sm leading-relaxed sm:grid-cols-2 short:mt-2.5 short:grid-cols-3 short:gap-2">
          {sections.map((s) => (
            <div key={s.title} className="rounded-xl border border-[#d6a64c]/20 bg-[#26120c] px-3.5 py-2.5 short:px-2.5 short:py-2">
              <div className="text-xs font-bold uppercase tracking-wide text-[#f4cf73] short:text-[10px]">
                {s.title}
              </div>
              <p className="mt-1 text-[13px] text-[#ecdcc0] short:mt-0.5 short:text-[11px] short:leading-snug">{s.body}</p>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#d9a23e] text-sm font-bold text-[#23100a] transition-colors hover:bg-[#e8b654] short:mt-3 short:min-h-[38px] short:text-xs"
        >
          {isVi ? 'Đã hiểu' : 'Got it'}
        </button>
      </div>
    </div>
  );
}
