"use client";

// Weekly training volume, then one exercise's estimated 1RM over time and its records.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart } from "@/components/charts/BarChart";
import { LineChart } from "@/components/charts/LineChart";
import { RequireAuth } from "@/components/RequireAuth";
import { api } from "@/lib/api";
import { labelize, recentWeekStarts, setsPerWeek, shortDate } from "@/lib/format";
import { formatWeight, fromKg } from "@/lib/units";
import type { ExerciseProgress, LoggedExercise, User, WeekVolume } from "@/lib/types";
import styles from "./progress.module.css";

const WEEKS = 8;

export function ProgressView() {
  return <RequireAuth>{(user) => <Charts user={user} />}</RequireAuth>;
}

function Charts({ user }: { user: User }) {
  const router = useRouter();
  const params = useSearchParams();
  const [volume, setVolume] = useState<WeekVolume[] | null>(null);
  const [logged, setLogged] = useState<LoggedExercise[] | null>(null);
  const [progress, setProgress] = useState<ExerciseProgress | null>(null);

  const selected = Number(params.get("exercise")) || logged?.[0]?.exercise_id || null;

  useEffect(() => {
    api<WeekVolume[]>(`/progress/volume?weeks=${WEEKS}`).then(setVolume);
    api<LoggedExercise[]>("/progress/exercises").then(setLogged);
  }, []);

  useEffect(() => {
    if (selected) api<ExerciseProgress>(`/progress/exercise/${selected}`).then(setProgress);
  }, [selected]);

  const weeks = recentWeekStarts(new Date(), WEEKS);
  const thisWeek = weeks.at(-1)!;
  const thisWeekByMuscle = (volume ?? []).filter((v) => v.week_start === thisWeek);

  return (
    <>
      <section className="card">
        <h2>Working sets per week</h2>
        {volume && (
          <BarChart
            title="Working sets per week"
            unit="sets"
            bars={setsPerWeek(volume, weeks).map((w) => ({
              label: shortDate(w.week_start),
              value: w.sets,
            }))}
          />
        )}
        {thisWeekByMuscle.length > 0 && (
          <>
            <h3 className={styles.subhead}>This week by muscle</h3>
            <ul className={styles.muscles}>
              {thisWeekByMuscle.map((v) => (
                <li key={v.muscle_group}>
                  <span>{labelize(v.muscle_group)}</span>
                  <span className="muted">{v.sets} sets</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="card form">
        <h2>Exercise progress</h2>
        {logged?.length === 0 ? (
          <p className="muted">Log a workout to see your progress here.</p>
        ) : (
          <select
            className="select"
            value={selected ?? ""}
            onChange={(e) => router.replace(`/progress?exercise=${e.target.value}`)}
            aria-label="Exercise"
          >
            {logged?.map((e) => (
              <option key={e.exercise_id} value={e.exercise_id}>
                {e.name}
              </option>
            ))}
            {/* An exercise opened from a workout but not in the list yet */}
            {selected && progress && !logged?.some((e) => e.exercise_id === selected) && (
              <option value={selected}>{progress.name}</option>
            )}
          </select>
        )}
        {progress && progress.exercise_id === selected && (
          <ExerciseDetail progress={progress} user={user} />
        )}
      </section>
    </>
  );
}

function ExerciseDetail({ progress, user }: { progress: ExerciseProgress; user: User }) {
  const { records, sessions } = progress;
  if (sessions.length === 0) return <p className="muted">No working sets logged yet.</p>;

  const fmt = (kg: number | null) => (kg === null ? "–" : formatWeight(kg, user.units));
  return (
    <>
      <div className={styles.records}>
        <div>
          <strong>{fmt(records.best_estimated_1rm_kg)}</strong>
          <span className="muted">Best est. 1RM</span>
        </div>
        <div>
          <strong>{fmt(records.heaviest_weight_kg)}</strong>
          <span className="muted">Heaviest set</span>
        </div>
        <div>
          <strong>{records.most_reps ?? "–"}</strong>
          <span className="muted">Most reps</span>
        </div>
        <div>
          <strong>{fmt(records.best_session_volume_kg)}</strong>
          <span className="muted">Best session volume</span>
        </div>
      </div>
      <h3 className={styles.subhead}>Estimated 1RM ({user.units})</h3>
      <LineChart
        title={`${progress.name} estimated one-rep max`}
        unit={user.units}
        points={sessions.map((s) => ({
          label: shortDate(s.date),
          value: fromKg(s.estimated_1rm_kg, user.units),
        }))}
      />
      <p className="muted">
        Estimated with the Epley formula from your best set each session. Warm-ups are left out.
      </p>
      <h3 className={styles.subhead}>Recent sessions</h3>
      <ul className={styles.sessions}>
        {sessions
          .slice(-5)
          .reverse()
          .map((s) => (
            <li key={s.workout_id}>
              <span>{shortDate(s.date)}</span>
              <span>
                {formatWeight(s.best_weight_kg, user.units)} × {s.best_reps}
              </span>
            </li>
          ))}
      </ul>
    </>
  );
}
