"use client";

// One exercise inside the active workout: its sets so far and a row to log the next one.
// The weight and reps boxes start with the last set's numbers, so a repeat set is one tap.
import { useState } from "react";
import { formatWeight, fromKg, toKg, weightStep } from "@/lib/units";
import type { Units } from "@/lib/types";
import type { ExerciseBlock } from "@/lib/workout";
import styles from "./ExerciseLogger.module.css";

export type NewSet = {
  exercise_id: number;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  is_warmup: boolean;
};

type Props = {
  block: ExerciseBlock;
  units: Units;
  onLog: (set: NewSet) => void;
  onDelete: (setId: number) => void;
};

export function ExerciseLogger({ block, units, onLog, onDelete }: Props) {
  const last = block.sets.at(-1);
  const [weight, setWeight] = useState(last ? String(fromKg(last.weight_kg, units)) : "");
  const [reps, setReps] = useState(
    last ? String(last.reps) : block.target ? String(block.target.target_rep_max) : "",
  );
  const [rpe, setRpe] = useState("");
  const [warmup, setWarmup] = useState(false);

  const step = weightStep(units);
  const valid = weight !== "" && reps !== "" && Number(weight) >= 0 && Number(reps) >= 0;

  function nudgeWeight(direction: 1 | -1) {
    const next = Math.max(0, (Number(weight) || 0) + direction * step);
    setWeight(String(Math.round(next * 10) / 10));
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    onLog({
      exercise_id: block.exercise_id,
      weight_kg: toKg(Number(weight), units),
      reps: Number(reps),
      rpe: rpe ? Number(rpe) : null,
      is_warmup: warmup,
    });
    setWarmup(false);
    setRpe("");
  }

  const target = block.target;
  const nextNumber = block.sets.filter((s) => !s.is_warmup).length + 1;
  return (
    <section className={`card ${styles.block}`}>
      <header className={styles.header}>
        <h2>{block.name}</h2>
        {target && (
          <span className="chip">
            {target.target_sets} × {target.target_rep_min}–{target.target_rep_max}
          </span>
        )}
      </header>

      {block.sets.length > 0 && (
        <ol className={styles.sets}>
          {block.sets.map((set) => (
            <li key={set.id} className={set.id < 0 ? styles.pending : undefined}>
              <span className={`${styles.setNumber} ${set.is_warmup ? styles.warm : ""}`}>
                {set.is_warmup ? "W" : set.set_number}
              </span>
              <span className={`${styles.setValue} num`}>
                {formatWeight(set.weight_kg, units)}
                <span className={styles.times}>×</span>
                {set.reps}
              </span>
              {set.rpe !== null && <span className={styles.rpe}>RPE {set.rpe}</span>}
              <button
                className={styles.remove}
                onClick={() => onDelete(set.id)}
                aria-label={`Delete set ${set.set_number}`}
                disabled={set.id < 0}
              >
                ✕
              </button>
            </li>
          ))}
        </ol>
      )}

      <form className={styles.entry} onSubmit={submit}>
        <div className={styles.stepper}>
          <span className={styles.stepLabel}>{units}</span>
          <button type="button" onClick={() => nudgeWeight(-1)} aria-label="Less weight">
            −
          </button>
          <input
            className="num"
            inputMode="decimal"
            placeholder="0"
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(",", "."))}
            aria-label={`Weight in ${units}`}
          />
          <button type="button" onClick={() => nudgeWeight(1)} aria-label="More weight">
            +
          </button>
        </div>
        <div className={styles.stepper}>
          <span className={styles.stepLabel}>reps</span>
          <button
            type="button"
            onClick={() => setReps(String(Math.max(0, (Number(reps) || 0) - 1)))}
            aria-label="One rep less"
          >
            −
          </button>
          <input
            className="num"
            inputMode="numeric"
            placeholder="0"
            value={reps}
            onChange={(e) => setReps(e.target.value.replace(/\D/g, ""))}
            aria-label="Reps"
          />
          <button
            type="button"
            onClick={() => setReps(String((Number(reps) || 0) + 1))}
            aria-label="One rep more"
          >
            +
          </button>
        </div>
        <select
          className="select"
          value={rpe}
          onChange={(e) => setRpe(e.target.value)}
          aria-label="RPE (optional)"
        >
          <option value="">RPE (optional)</option>
          {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => (
            <option key={v} value={v}>
              RPE {v}
            </option>
          ))}
        </select>
        <label className={`${styles.warmup} ${warmup ? styles.warmupOn : ""}`}>
          <input type="checkbox" checked={warmup} onChange={(e) => setWarmup(e.target.checked)} />
          Warm-up
        </label>
        <button className={`btn btn-primary btn-lg ${styles.log}`} disabled={!valid}>
          {warmup ? "Log warm-up" : `Log set ${nextNumber}`}
        </button>
      </form>
    </section>
  );
}
