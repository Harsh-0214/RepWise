// The math behind the hand-drawn SVG charts: map data values to pixels and pick round
// numbers for the axis. Kept separate from the React components so it can be unit tested.

/** Returns a function mapping a value in [d0, d1] to a pixel in [r0, r1]. */
export function linearScale(
  [d0, d1]: [number, number],
  [r0, r1]: [number, number],
): (value: number) => number {
  if (d0 === d1) return () => (r0 + r1) / 2; // one data point: draw it in the middle
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/**
 * Round axis labels covering [min, max], e.g. (93, 127) -> [90, 100, 110, 120, 130].
 * Step sizes are 1, 2 or 5 times a power of ten, which is what people find easy to read.
 */
export function niceTicks(min: number, max: number, targetCount = 4): number[] {
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const rawStep = (max - min) / targetCount;
  const power = 10 ** Math.floor(Math.log10(rawStep));
  const fraction = rawStep / power;
  const step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6); // trim floating point noise like 0.30000000004
  }
  return ticks;
}

/** SVG path "M x y L x y ..." through the points. */
export function linePath(points: { x: number; y: number }[]): string {
  return points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
}
