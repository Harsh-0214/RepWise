// A small line chart drawn with plain SVG, no chart library. Used for estimated 1RM over
// time and, later, bodyweight trends. The viewBox makes it scale to any screen width.
import { linePath, linearScale, niceTicks } from "@/lib/chart";
import styles from "./charts.module.css";

export type LinePoint = { label: string; value: number };

type Props = {
  points: LinePoint[];
  /** Optional second line, e.g. a 7-day average, drawn dashed. */
  secondary?: (number | null)[];
  unit: string;
  title: string;
};

const WIDTH = 320;
const HEIGHT = 180;
const PAD = { top: 12, right: 12, bottom: 24, left: 40 };

export function LineChart({ points, secondary, unit, title }: Props) {
  if (points.length === 0) return null;
  const values = points.map((p) => p.value);
  const extra = (secondary ?? []).filter((v): v is number => v !== null);
  const ticks = niceTicks(Math.min(...values, ...extra), Math.max(...values, ...extra));
  const x = linearScale([0, points.length - 1], [PAD.left, WIDTH - PAD.right]);
  const y = linearScale([ticks[0], ticks.at(-1)!], [HEIGHT - PAD.bottom, PAD.top]);
  const coords = points.map((p, i) => ({ x: x(i), y: y(p.value) }));
  const secondaryCoords = (secondary ?? [])
    .map((v, i) => (v === null ? null : { x: x(i), y: y(v) }))
    .filter((c): c is { x: number; y: number } => c !== null);
  // Label at most ~4 dates along the bottom so they don't overlap on a phone.
  const labelEvery = Math.max(1, Math.ceil(points.length / 4));

  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`${title}: from ${values[0]} to ${values.at(-1)} ${unit}`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line className={styles.grid} x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} />
          <text className={styles.axis} x={PAD.left - 6} y={y(t) + 4} textAnchor="end">
            {t}
          </text>
        </g>
      ))}
      {points.map((p, i) =>
        i % labelEvery === 0 || i === points.length - 1 ? (
          <text
            key={i}
            className={styles.axis}
            x={x(i)}
            y={HEIGHT - 6}
            // Align the end labels inward so they aren't cut off at the edges.
            textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
          >
            {p.label}
          </text>
        ) : null,
      )}
      {secondaryCoords.length > 1 && (
        <path className={styles.secondary} d={linePath(secondaryCoords)} />
      )}
      {/* Soft fill under the line: the line path, then down to the axis and back. */}
      <path
        className={styles.area}
        d={`${linePath(coords)} L${coords.at(-1)!.x} ${HEIGHT - PAD.bottom} L${coords[0].x} ${HEIGHT - PAD.bottom} Z`}
      />
      <path className={styles.line} d={linePath(coords)} />
      {coords.map((c, i) => (
        <circle
          key={i}
          className={i === coords.length - 1 ? styles.lastDot : styles.dot}
          cx={c.x}
          cy={c.y}
          r={i === coords.length - 1 ? 5 : 3}
        >
          <title>
            {points[i].label}: {points[i].value} {unit}
          </title>
        </circle>
      ))}
    </svg>
  );
}
