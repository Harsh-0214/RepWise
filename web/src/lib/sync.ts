// Rules for the offline outbox (see outbox.ts). Pure functions, tested in sync.test.ts.
import type { WorkoutSet } from "./types.ts";

/** A set saved on this phone that the server hasn't confirmed yet. */
export type PendingSet = {
  client_id: string; // random UUID, made when the set is logged; the server dedupes on it
  workout_id: number;
  exercise_id: number;
  exercise_name: string;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  is_warmup: boolean;
  completed_at: string;
};

/** Should a failed send be tried again later? No connection (status 0), a server error or
 * "too many requests" can clear up by themselves. Any other 4xx means the set itself is
 * wrong (say the workout was deleted), so retrying would fail forever. */
export function isRetryable(status: number): boolean {
  return status === 0 || status === 408 || status === 429 || status >= 500;
}

/** Wait 2 s, 4 s, 8 s... between retries, capped at 60 s, so a dead network isn't hammered. */
export function retryDelay(attempt: number): number {
  return Math.min(60_000, 2_000 * 2 ** Math.max(0, attempt));
}

/** Pending sets get stable negative ids so React can key them before the server gives a real
 * id. Derived from the UUID so the same set keeps the same id across reloads. */
export function pendingId(clientId: string): number {
  let hash = 0;
  for (const char of clientId) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return -(Math.abs(hash) + 1);
}

/** The workout's sets as the server knows them, plus pending ones it doesn't have yet, in the
 * order they were done. set_number is recounted per exercise so pending sets slot in. */
export function mergePending(
  serverSets: WorkoutSet[],
  pending: PendingSet[],
): (WorkoutSet & { pending?: boolean })[] {
  const known = new Set(serverSets.map((s) => s.client_id).filter(Boolean));
  const extra = pending
    .filter((p) => !known.has(p.client_id))
    .map((p) => ({
      id: pendingId(p.client_id),
      client_id: p.client_id,
      exercise_id: p.exercise_id,
      exercise_name: p.exercise_name,
      muscle_group: "chest" as const, // not shown while pending
      set_number: 0,
      weight_kg: p.weight_kg,
      reps: p.reps,
      rpe: p.rpe,
      is_warmup: p.is_warmup,
      completed_at: p.completed_at,
      pending: true,
    }));
  const all = [...serverSets, ...extra].sort((a, b) =>
    a.completed_at < b.completed_at ? -1 : a.completed_at > b.completed_at ? 1 : 0,
  );
  const counts = new Map<number, number>();
  return all.map((s) => {
    const n = (counts.get(s.exercise_id) ?? 0) + 1;
    counts.set(s.exercise_id, n);
    return { ...s, set_number: n };
  });
}
