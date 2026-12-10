// Small display helpers. Pure functions, tested in format.test.ts.

/** "full_body" -> "Full body" */
export function labelize(value: string): string {
  const words = value.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "2026-03-09" (a plain date) -> "Mar 9". Parsed as local date parts, so no time zone shift. */
export function shortDate(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
  });
}

/** A timestamp -> "Mon, Mar 9, 6:05 PM" in the phone's time zone. */
export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Sum sets per week across muscle groups, filling weeks with no training with 0. */
export function setsPerWeek(
  rows: { week_start: string; sets: number }[],
  weekStarts: string[],
): { week_start: string; sets: number }[] {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.week_start, (totals.get(row.week_start) ?? 0) + row.sets);
  return weekStarts.map((w) => ({ week_start: w, sets: totals.get(w) ?? 0 }));
}

/** The Monday of the week containing `today`, and the `count - 1` Mondays before it. */
export function recentWeekStarts(today: Date, count: number): string[] {
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7)); // getDay: Sunday=0
  const weeks: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(monday);
    d.setDate(monday.getDate() - 7 * i);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    weeks.push(`${d.getFullYear()}-${mm}-${dd}`);
  }
  return weeks;
}

/** A Date -> "2026-12-10" using the phone's own calendar day (not UTC). */
export function localISODate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

/** "+0.4" / "−1.2" / "0": a change with its sign, for trend labels. */
export function signed(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  if (rounded === 0) return "0";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}`;
}

/** 2250 -> "2.25 L" */
export function litres(ml: number): string {
  return `${Number((ml / 1000).toFixed(2))} L`;
}
