// Hand-drawn SVG illustrations: gym kit drawn in the same line style as the logo.
// They take their color from CSS (currentColor), so they work in dark and light themes.

/** A loaded barbell seen from the front: big plates outside, smaller ones inside. */
export function Barbell({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 120" className={className} aria-hidden fill="none">
      <g stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 60h308" />
        <rect x="40" y="10" width="26" height="100" rx="7" />
        <rect x="70" y="24" width="18" height="72" rx="6" />
        <rect x="92" y="38" width="12" height="44" rx="5" />
        <rect x="254" y="10" width="26" height="100" rx="7" />
        <rect x="232" y="24" width="18" height="72" rx="6" />
        <rect x="216" y="38" width="12" height="44" rx="5" />
        <path d="M110 52v16M210 52v16" />
      </g>
      {/* Knurl marks in the middle of the bar */}
      <g stroke="currentColor" strokeWidth="2" opacity="0.5">
        <path d="M130 55l6 10M140 55l6 10M150 55l6 10M160 55l6 10M170 55l6 10M180 55l6 10" />
      </g>
    </svg>
  );
}

/** A weight plate seen face on, with its center hole and grip cut-outs. */
export function Plate({ className, label = "20" }: { className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden fill="none">
      <circle cx="100" cy="100" r="94" stroke="currentColor" strokeWidth="6" />
      <circle cx="100" cy="100" r="74" stroke="currentColor" strokeWidth="2" opacity="0.5" />
      <circle cx="100" cy="100" r="16" stroke="currentColor" strokeWidth="6" />
      <path
        d="M58 60a56 56 0 0 1 24-16M142 140a56 56 0 0 1-24 16"
        stroke="currentColor"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <text
        x="100"
        y="150"
        textAnchor="middle"
        fill="currentColor"
        fontSize="22"
        fontWeight="800"
        letterSpacing="2"
      >
        {label} KG
      </text>
    </svg>
  );
}

/** A trophy for records, for empty states. */
export function TrophyArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden fill="none">
      <g stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M36 18h48v26a24 24 0 0 1-48 0z" />
        <path d="M36 28H20a16 16 0 0 0 18 22M84 28h16a16 16 0 0 1-18 22" />
        <path d="M60 68v16M44 102h32M48 84h24v18H48z" />
      </g>
      <path
        d="M60 30l3.5 7 7.5 1-5.5 5.2 1.4 7.6L60 47l-6.9 3.8 1.4-7.6L49 38l7.5-1z"
        fill="currentColor"
      />
    </svg>
  );
}
