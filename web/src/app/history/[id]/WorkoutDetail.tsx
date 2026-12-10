"use client";

// One past workout: duration, sets and volume, each exercise's sets, notes, and delete.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/RequireAuth";
import { api, send, ApiError } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { formatDuration } from "@/lib/timer";
import { formatWeight } from "@/lib/units";
import type { Workout } from "@/lib/types";
import { groupIntoBlocks } from "@/lib/workout";
import styles from "../history.module.css";

export function WorkoutDetail({ id }: { id: number }) {
  const router = useRouter();
  const [workout, setWorkout] = useState<Workout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api<Workout>(`/workouts/${id}`)
      .then((w) => {
        setWorkout(w);
        setNotes(w.notes);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load"));
  }, [id]);

  async function saveNotes() {
    await send("PATCH", `/workouts/${id}`, { notes });
    setSaved(true);
  }

  async function remove() {
    if (!window.confirm("Delete this workout and all its sets?")) return;
    await send("DELETE", `/workouts/${id}`);
    router.replace("/history");
  }

  if (error) return <p className="error">{error}</p>;
  if (!workout) return <div className="skeleton" />;

  const working = workout.sets.filter((s) => !s.is_warmup);
  const volume = working.reduce((sum, s) => sum + s.weight_kg * s.reps, 0);
  const blocks = groupIntoBlocks({ planned: [], sets: workout.sets });

  return (
    <RequireAuth>
      {(user) => (
        <>
          <Link href="/history" className={styles.back}>
            ← History
          </Link>
          <header>
            <p className="eyebrow">{dateTime(workout.started_at)}</p>
            <h1>{workout.template_name ?? "Workout"}</h1>
          </header>
          <div className={`card ${styles.stats}`}>
            <div className={styles.stat}>
              <strong>
                {workout.ended_at
                  ? formatDuration(workout.started_at, Date.parse(workout.ended_at))
                  : "In progress"}
              </strong>
              <span className="muted">Duration</span>
            </div>
            <div className={styles.stat}>
              <strong>{working.length}</strong>
              <span className="muted">Working sets</span>
            </div>
            <div className={styles.stat}>
              <strong>{formatWeight(volume, user.units)}</strong>
              <span className="muted">Volume</span>
            </div>
          </div>
          {blocks.map((b) => (
            <section key={b.exercise_id} className="card">
              <Link href={`/progress?exercise=${b.exercise_id}`} className={styles.exerciseLink}>
                <h2>{b.name}</h2>
                <span>Progress</span>
              </Link>
              <ol className={styles.sets}>
                {b.sets.map((s) => (
                  <li key={s.id} className={s.is_warmup ? styles.warmupRow : undefined}>
                    <span className={styles.setNo}>{s.is_warmup ? "W" : s.set_number}</span>
                    <strong>
                      {formatWeight(s.weight_kg, user.units)} × {s.reps}
                    </strong>
                    {s.rpe !== null && <span className="muted">RPE {s.rpe}</span>}
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <div className="card form">
            <label className="field">
              Notes
              <textarea
                className="input"
                rows={3}
                value={notes}
                maxLength={2000}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setSaved(false);
                }}
              />
            </label>
            <button className="btn" onClick={saveNotes} disabled={saved || notes === workout.notes}>
              {saved ? "Saved" : "Save notes"}
            </button>
          </div>
          <button className="btn btn-danger" onClick={remove}>
            Delete workout
          </button>
        </>
      )}
    </RequireAuth>
  );
}
