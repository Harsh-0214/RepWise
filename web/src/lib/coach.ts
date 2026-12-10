// Small display helpers for the coach screen. Pure functions, tested in coach.test.ts.
import type { CoachReason, Units } from "./types.ts";
import { fromKg } from "./units.ts";

/** "62.5 kg × 8 reps × 3 sets", or "Your pick × 10 reps × 3 sets" with no weight yet.
 * Bodyweight lifts (0 kg) show just the reps. */
export function formatTarget(
  weightKg: number | null,
  reps: number,
  sets: number,
  units: Units,
): string {
  const load =
    weightKg === null
      ? "Your pick"
      : weightKg === 0
        ? "Bodyweight"
        : `${fromKg(weightKg, units)} ${units}`;
  return `${load} × ${reps} reps × ${sets} sets`;
}

const REASONS: Record<CoachReason, string> = {
  start: "First time",
  add_weight: "Add weight",
  add_reps: "Add a rep",
  build_up: "Build up",
  deload: "Deload",
};

export function reasonLabel(reason: CoachReason): string {
  return REASONS[reason];
}

/** Clamp the "days a week you plan to train" setting to 1–7, defaulting to 3. */
export function parseDaysPerWeek(value: string | null): number {
  const days = Number(value);
  return Number.isInteger(days) && days >= 1 && days <= 7 ? days : 3;
}
