/**
 * Bespoke inline SVG carved-gold & lacquerware emblem lockup for Ô Ăn Quan.
 */
export function TitleEmblem() {
  return (
    <svg
      viewBox="0 0 460 154"
      className="w-[min(430px,88vw)] h-auto drop-shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
      role="img"
      aria-label="Ô Ăn Quan"
    >
      <defs>
        <linearGradient id="oaq-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff0b8" />
          <stop offset="48%" stopColor="#e6b650" />
          <stop offset="100%" stopColor="#a87020" />
        </linearGradient>
        <linearGradient id="oaq-plaque" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(78,24,16,0.92)" />
          <stop offset="100%" stopColor="rgba(36,14,10,0.94)" />
        </linearGradient>
      </defs>

      {/* Ornamental lotus crest top */}
      <g transform="translate(230,22)">
        <path
          d="M0 -14 C6 -6, 7 2, 0 8 C-7 2, -6 -6, 0 -14Z"
          fill="url(#oaq-gold)"
        />
        <path
          d="M-6 4 C-14 -4, -22 0, -18 8 C-12 10, -8 8, -6 4Z"
          fill="#d9a444"
          opacity="0.9"
        />
        <path
          d="M6 4 C14 -4, 22 0, 18 8 C12 10, 8 8, 6 4Z"
          fill="#d9a444"
          opacity="0.9"
        />
        <line x1="-110" y1="4" x2="-28" y2="4" stroke="url(#oaq-gold)" strokeWidth="1.5" opacity="0.7" />
        <line x1="28" y1="4" x2="110" y2="4" stroke="url(#oaq-gold)" strokeWidth="1.5" opacity="0.7" />
        <circle cx="-116" cy="4" r="3" fill="#e6b650" />
        <circle cx="116" cy="4" r="3" fill="#e6b650" />
      </g>

      {/* Lacquer capsule plaque backdrop */}
      <rect
        x="24"
        y="36"
        width="412"
        height="92"
        rx="46"
        fill="url(#oaq-plaque)"
        stroke="url(#oaq-gold)"
        strokeWidth="2.5"
      />
      <rect
        x="33"
        y="44"
        width="394"
        height="76"
        rx="38"
        fill="none"
        stroke="#e6b650"
        strokeWidth="1"
        strokeOpacity="0.45"
      />

      {/* Side Quan stone emblems */}
      <g transform="translate(64,82)">
        <circle r="15" fill="#2c7a5b" stroke="#f0c869" strokeWidth="2" />
        <circle r="5.5" fill="#f7da83" />
      </g>
      <g transform="translate(396,82)">
        <circle r="15" fill="#2c7a5b" stroke="#f0c869" strokeWidth="2" />
        <circle r="5.5" fill="#f7da83" />
      </g>

      {/* Main Vietnamese Display Typography */}
      <text
        x="230"
        y="99"
        textAnchor="middle"
        fill="url(#oaq-gold)"
        stroke="#220c08"
        strokeWidth="4"
        paintOrder="stroke fill"
        style={{
          fontFamily: '"Playfair Display", Georgia, serif',
          fontSize: '46px',
          fontWeight: 700,
          letterSpacing: '0.04em',
        }}
      >
        Ô ĂN QUAN
      </text>

      {/* Subtle decorative bottom diamond rule */}
      <g transform="translate(230,140)">
        <line x1="-88" y1="0" x2="-12" y2="0" stroke="url(#oaq-gold)" strokeWidth="1.2" opacity="0.65" />
        <polygon points="0,-6 6,0 0,6 -6,0" fill="url(#oaq-gold)" />
        <line x1="12" y1="0" x2="88" y2="0" stroke="url(#oaq-gold)" strokeWidth="1.2" opacity="0.65" />
      </g>
    </svg>
  );
}
