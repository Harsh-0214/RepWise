// Rest timer math. The timer stores the moment it ends (not a counter that ticks down),
// so it stays correct even if the phone sleeps and JavaScript pauses for a while.

export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** 90 -> "1:30", 5 -> "0:05" */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Elapsed time of a workout: "42 min" or "1 h 05 min" */
export function formatDuration(startIso: string, endMs: number): string {
  const minutes = Math.max(0, Math.floor((endMs - Date.parse(startIso)) / 60000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}
