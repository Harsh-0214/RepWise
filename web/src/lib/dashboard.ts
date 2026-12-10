// Numbers for the home dashboard: streak, the activity grid and what to train next.
// Pure functions (dates in, numbers out), tested in dashboard.test.ts.
import { localISODate, recentWeekStarts } from "./format.ts";

/** The Monday (as "YYYY-MM-DD") of the week a date falls in, on the phone's calendar. */
function mondayOf(date: Date): string {
  return recentWeekStarts(date, 1)[0];
}

/**
 * How many weeks in a row the user has trained at least once.
 * This week counts if it has a workout; if it doesn't yet, the streak isn't broken until
 * the week is over, so we count back from last week instead.
 */
export function weekStreak(workoutTimes: string[], today: Date): number {
  const trained = new Set(workoutTimes.map((t) => mondayOf(new Date(t))));
  const weeks = recentWeekStarts(today, 260).reverse(); // this week first, ~5 years back
  let start = 0;
  if (!trained.has(weeks[0])) start = 1;
  let streak = 0;
  for (let i = start; i < weeks.length && trained.has(weeks[i]); i++) streak++;
  return streak;
}

export type ActivityDay = { date: string; count: number; future: boolean };

/**
 * A grid of the last `weeks` weeks, Monday to Sunday, with how many workouts each day had.
 * Returned as columns (one per week, oldest first), like a contributions graph.
 */
export function activityGrid(workoutTimes: string[], today: Date, weeks = 12): ActivityDay[][] {
  const counts = new Map<string, number>();
  for (const t of workoutTimes) {
    const day = localISODate(new Date(t));
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const todayIso = localISODate(today);
  return recentWeekStarts(today, weeks).map((monday) => {
    const [y, m, d] = monday.split("-").map(Number);
    return Array.from({ length: 7 }, (_, i) => {
      const date = localISODate(new Date(y, m - 1, d + i));
      return { date, count: counts.get(date) ?? 0, future: date > todayIso };
    });
  });
}

/**
 * Which template to suggest next: the one done least recently (never done comes first),
 * so a Push/Pull/Legs rotation keeps itself in order. `recentNames` is newest first.
 */
export function nextTemplate<T extends { name: string }>(
  templates: T[],
  recentNames: (string | null)[],
): T | null {
  if (templates.length === 0) return null;
  const lastSeen = (name: string) => {
    const i = recentNames.indexOf(name);
    return i === -1 ? Infinity : i;
  };
  return templates.reduce((best, t) => (lastSeen(t.name) > lastSeen(best.name) ? t : best));
}

/** The time of day as a greeting. */
export function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 5) return "Late one";
  if (h < 12) return "Morning";
  if (h < 18) return "Afternoon";
  return "Evening";
}
