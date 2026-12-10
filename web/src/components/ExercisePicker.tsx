"use client";

// Search box + muscle filter + list of exercises. Used on the Exercises page, and later
// when adding an exercise to a workout (pass onPick to make each row a button).
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { labelize } from "@/lib/format";
import { MUSCLE_GROUPS, type Exercise } from "@/lib/types";
import { PlusIcon } from "./icons";
import styles from "./ExercisePicker.module.css";

type Props = {
  onPick?: (exercise: Exercise) => void;
  /** Bump this number to reload the list (e.g. after adding a custom exercise). */
  reloadKey?: number;
};

export function ExercisePicker({ onPick, reloadKey = 0 }: Props) {
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("");
  const [exercises, setExercises] = useState<Exercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Wait 250ms after the last keystroke before searching, so typing doesn't fire a request per letter.
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (muscle) params.set("muscle", muscle);
      api<Exercise[]>(`/exercises?${params}`)
        .then((list) => {
          setExercises(list);
          setError(null);
        })
        .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load"));
    }, 250);
    return () => clearTimeout(timer);
  }, [query, muscle, reloadKey]);

  return (
    <div className={styles.picker}>
      <div className={styles.filters}>
        <input
          className="input"
          type="search"
          placeholder="Search exercises"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search exercises"
        />
        <select
          className="select"
          value={muscle}
          onChange={(e) => setMuscle(e.target.value)}
          aria-label="Muscle group"
        >
          <option value="">All muscles</option>
          {MUSCLE_GROUPS.map((m) => (
            <option key={m} value={m}>
              {labelize(m)}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      {exercises === null ? (
        <div className="skeleton" />
      ) : exercises.length === 0 ? (
        <p className="muted">No exercises match.</p>
      ) : (
        <ul className={styles.list}>
          {exercises.map((exercise) => {
            const content = (
              <>
                <span className={styles.avatar} aria-hidden>
                  {exercise.name.charAt(0)}
                </span>
                <span className={styles.text}>
                  <span className={styles.name}>
                    {exercise.name}
                    {exercise.is_custom && <span className="chip">Custom</span>}
                  </span>
                  <span className={styles.meta}>
                    {labelize(exercise.muscle_group)} · {labelize(exercise.equipment)}
                  </span>
                </span>
                {onPick && (
                  <span className={styles.add}>
                    <PlusIcon size={20} />
                  </span>
                )}
              </>
            );
            return (
              <li key={exercise.id}>
                {onPick ? (
                  <button type="button" className={styles.item} onClick={() => onPick(exercise)}>
                    {content}
                  </button>
                ) : (
                  <div className={styles.item}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
