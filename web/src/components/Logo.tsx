// The RepWise logo. The mark is an "R" built from gym kit: the stem is a barbell and the
// bowl is a weight plate. Drawn as SVG so it stays sharp at any size.
import styles from "./Logo.module.css";

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className={styles.mark}>
      <rect width="64" height="64" rx="15" className={styles.tile} />
      <g
        fill="none"
        className={styles.glyph}
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M19 49V15" />
        <circle cx="33" cy="25" r="10" />
        <path d="M35 35l10 14" />
      </g>
      <circle cx="33" cy="25" r="2.6" className={styles.hole} />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <span className={styles.logo} style={{ fontSize: size * 0.72 }}>
      <LogoMark size={size} />
      <span className={styles.word}>
        rep<span className={styles.wise}>wise</span>
      </span>
    </span>
  );
}
