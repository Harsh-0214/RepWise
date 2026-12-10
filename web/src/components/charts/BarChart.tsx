// A vertical bar chart in plain SVG. Used for working sets per week.
import { linearScale, niceTicks } from "@/lib/chart";
import styles from "./charts.module.css";

export type Bar = { label: string; value: number };

const WIDTH = 320;
const HEIGHT = 160;
const PAD = { top: 12, right: 8, bottom: 24, left: 32 };

export function BarChart({ bars, title, unit }: { bars: Bar[]; title: string; unit: string }) {
  if (bars.length === 0) return null;
  const ticks = niceTicks(0, Math.max(...bars.map((b) => b.value), 1));
  const y = linearScale([0, ticks.at(-1)!], [HEIGHT - PAD.bottom, PAD.top]);
  const slot = (WIDTH - PAD.left - PAD.right) / bars.length;
  const barWidth = Math.min(28, slot * 0.6);

  return (
    <svg className={styles.chart} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={title}>
      {ticks.map((t) => (
        <g key={t}>
          <line className={styles.grid} x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} />
          <text className={styles.axis} x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {bars.map((b, i) => {
        const cx = PAD.left + slot * i + slot / 2;
        return (
          <g key={b.label}>
            <rect
              className={styles.bar}
              x={cx - barWidth / 2}
              y={y(b.value)}
              width={barWidth}
              height={HEIGHT - PAD.bottom - y(b.value)}
              rx={3}
            >
              <title>
                {b.label}: {b.value} {unit}
              </title>
            </rect>
            {/* With many bars, label every other one so the dates don't overlap. */}
            {(bars.length <= 5 || (bars.length - 1 - i) % 2 === 0) && (
              <text className={styles.axis} x={cx} y={HEIGHT - 6} textAnchor="middle">
                {b.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
