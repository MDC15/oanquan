import type { ReactionItem } from '../game/types';

export function QuanStoneIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <ellipse cx="12" cy="18.5" rx="7" ry="2.6" fill="#4f1c14" stroke="#1f0d0a" strokeWidth="1.4" />
      <path
        d="M6.5 17.5 C6.5 10.5, 8 7, 12 6.5 C16 7, 17.5 10.5, 17.5 17.5 Z"
        fill="#2e8360"
        stroke="#133326"
        strokeWidth="1.4"
      />
      <rect x="6.5" y="13.8" width="11" height="2" rx="1" fill="#e6b852" />
      <circle cx="12" cy="4.8" r="2.1" fill="#f7da83" stroke="#7d5316" strokeWidth="1.2" />
    </svg>
  );
}

export function ReactionSvg({ kind, className = 'w-5 h-5' }: { kind: ReactionItem['kind']; className?: string }) {
  switch (kind) {
    case 'clap':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <path d="M8 14L6 7.5a1.5 1.5 0 0 1 2.9-.8L10.5 11" stroke="#f6cf73" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M10.5 11L9.5 5.5a1.5 1.5 0 0 1 2.9-.6L14 11" stroke="#f6cf73" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M8 14c1 3.8 3.6 5.5 6.8 5 3.1-.5 4.8-3.4 4.2-6.5L17.8 7a1.4 1.4 0 0 0-2.7.5L15 11" stroke="#ffe49e" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 5l1.5 1.5M19 4l-1.2 1.8" stroke="#ffd166" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'fire':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12.5 3c1.6 3.2 5 5.2 5 10.2a5.5 5.5 0 1 1-11 0c0-2.8 1.5-5 2.7-6.4.2 1.9 1.2 2.9 1.9 3.1C10.9 7.1 11.4 4.8 12.5 3Z"
            fill="#f26b3a"
            stroke="#5e1b0a"
            strokeWidth="1.4"
          />
          <path
            d="M12.2 10.5c1.1 1.6 2.5 2.8 2.5 5a2.6 2.6 0 1 1-5.2 0c0-1.4.8-2.4 1.4-3.1.2.9.7 1.3 1.1 1.4.1-1.3.1-2.2.2-3.3Z"
            fill="#ffe285"
          />
        </svg>
      );
    case 'wait':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="#46281c" stroke="#f0c365" strokeWidth="1.8" />
          <path d="M12 7.5V12l3.2 2.2" stroke="#ffe5a3" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'laugh':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="#e6b24c" stroke="#4f2c12" strokeWidth="1.4" />
          <path d="M7.5 10c.7-1 1.9-1 2.6 0M13.9 10c.7-1 1.9-1 2.6 0" stroke="#3b1d0c" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M7.5 13.5c.8 2.8 2.7 4 4.5 4s3.7-1.2 4.5-4H7.5Z" fill="#7d251b" />
        </svg>
      );
    case 'sweat':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" fill="#d9a452" stroke="#4f2c12" strokeWidth="1.4" />
          <path d="M8 10.2h2.2M13.8 10.2H16" stroke="#3b1d0c" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M8.5 15.6c1.8-1.4 5.2-1.4 7 0" stroke="#3b1d0c" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M18.2 5.2c1.1 1.8 1.8 2.8 1.8 3.8a1.8 1.8 0 1 1-3.6 0c0-1 .7-2 1.8-3.8Z" fill="#6ad1e6" />
        </svg>
      );
    case 'bow':
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 4.2l2.1 4.5 4.9.6-3.6 3.4.9 4.9-4.3-2.4-4.3 2.4.9-4.9L5 9.3l4.9-.6L12 4.2Z"
            fill="#f5cb62"
            stroke="#5c3610"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
