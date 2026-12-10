"use client";

// The gym screen. With no workout running it offers "start"; with one running it shows each
// exercise with its sets, the rest timer, and Finish.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ExerciseLogger, type NewSet } from "@/components/ExerciseLogger";
import { ExercisePicker } from "@/components/ExercisePicker";
import { RequireAuth } from "@/components/RequireAuth";
import { RestTimer } from "@/components/RestTimer";
import { PlusIcon } from "@/components/icons";
import { api, send, ApiError } from "@/lib/api";
import { formatDuration } from "@/lib/timer";
import type { Template, User, Workout, WorkoutSet } from "@/lib/types";
import { groupIntoBlocks } from "@/lib/workout";
import styles from "./WorkoutScreen.module.css";

const REST_SECONDS = 90;

export function WorkoutScreen() {
  return <RequireAuth>{(user) => <ActiveOrStart user={user} />}</RequireAuth>;
}

function ActiveOrStart({ user }: { user: User }) {
  // undefined = still loading, null = no workout running
  const [workout, setWorkout] = useState<Workout | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Workout | null>("/workouts/active")
      .then(setWorkout)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load"));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (workout === undefined) return <div className="skeleton" />;
  if (workout === null) return <StartPanel onStarted={setWorkout} />;
  return <ActiveWorkout user={user} workout={workout} setWorkout={setWorkout} />;
}

function StartPanel({ onStarted }: { onStarted: (w: Workout) => void }) {
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Template[]>("/templates").then(setTemplates).catch(() => setTemplates([]));
  }, []);

  async function start(templateId: number | null) {
    try {
      onStarted(await send<Workout>("POST", "/workouts", { template_id: templateId }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start");
    }
  }

  return (
    <>
      <header>
        <p className="eyebrow">Ready when you are</p>
        <h1>Start a workout</h1>
      </header>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary btn-lg btn-block" onClick={() => start(null)}>
        <PlusIcon size={20} /> Start empty workout
      </button>
      <section className="stack">
        <div className={styles.sectionHeader}>
          <h3>Your templates</h3>
          <Link href="/templates">Manage</Link>
        </div>
        {templates === null ? (
          <div className="skeleton" />
        ) : templates.length === 0 ? (
          <div className={`card ${styles.empty}`}>
            <p>Save your usual routine, like &ldquo;Push day&rdquo;, to start it in one tap.</p>
            <Link href="/templates" className="btn">
              Create a template
            </Link>
          </div>
        ) : (
          templates.map((t) => (
            <button key={t.id} className={`card ${styles.template}`} onClick={() => start(t.id)}>
              <span className={styles.templateText}>
                <strong>{t.name}</strong>
                <span className="muted">{t.exercises.map((e) => e.name).join(" · ")}</span>
              </span>
              <span className={styles.go}>Start</span>
            </button>
          ))
        )}
      </section>
    </>
  );
}

type ActiveProps = {
  user: User;
  workout: Workout;
  setWorkout: (w: Workout | null) => void;
};

function ActiveWorkout({ user, workout, setWorkout }: ActiveProps) {
  const router = useRouter();
  const storageKey = `repwise:workout:${workout.id}`;
  const [added, setAdded] = useState<{ id: number; name: string }[]>([]);
  const [picking, setPicking] = useState(false);
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Remember on this device which exercises were added and when rest ends, so a page reload
  // in the middle of a workout doesn't lose them.
  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    /* eslint-disable react-hooks/set-state-in-effect -- loading saved state once on mount */
    setAdded(saved.added ?? []);
    setRestEndsAt(saved.restEndsAt ?? null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [storageKey]);
  const persist = useCallback(
    (next: { added?: typeof added; restEndsAt?: number | null }) => {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
      localStorage.setItem(storageKey, JSON.stringify({ ...saved, ...next }));
    },
    [storageKey],
  );

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  function changeRest(endsAt: number | null) {
    setRestEndsAt(endsAt);
    persist({ restEndsAt: endsAt });
  }

  async function logSet(newSet: NewSet) {
    // Optimistic update: show the set at once with a temporary negative id, then swap in the
    // saved one when the server answers. If saving fails, take it back out and say so.
    const tempId = -Date.now();
    const block = workout.sets.filter((s) => s.exercise_id === newSet.exercise_id);
    const exerciseName =
      block[0]?.exercise_name ??
      workout.planned.find((p) => p.exercise_id === newSet.exercise_id)?.name ??
      added.find((a) => a.id === newSet.exercise_id)?.name ??
      "";
    const optimistic: WorkoutSet = {
      ...newSet,
      id: tempId,
      exercise_name: exerciseName,
      muscle_group: "chest",
      set_number: block.length + 1,
      completed_at: new Date().toISOString(),
    };
    let current: Workout = { ...workout, sets: [...workout.sets, optimistic] };
    setWorkout(current);
    changeRest(Date.now() + REST_SECONDS * 1000);
    try {
      const saved = await send<WorkoutSet>("POST", `/workouts/${workout.id}/sets`, newSet);
      current = { ...current, sets: current.sets.map((s) => (s.id === tempId ? saved : s)) };
      setWorkout(current);
      setError(null);
    } catch (err) {
      setWorkout({ ...current, sets: current.sets.filter((s) => s.id !== tempId) });
      setError(err instanceof ApiError ? err.message : "Could not save the set");
    }
  }

  async function deleteSet(setId: number) {
    try {
      await send("DELETE", `/sets/${setId}`);
      setWorkout({ ...workout, sets: workout.sets.filter((s) => s.id !== setId) });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete");
    }
  }

  async function finish() {
    const hasSets = workout.sets.length > 0;
    const question = hasSets ? "Finish and save this workout?" : "No sets logged. Discard this workout?";
    if (!window.confirm(question)) return;
    try {
      if (hasSets) {
        await send("PATCH", `/workouts/${workout.id}`, { finished: true });
      } else {
        await send("DELETE", `/workouts/${workout.id}`);
      }
      localStorage.removeItem(storageKey);
      setWorkout(null);
      router.push(hasSets ? `/history/${workout.id}` : "/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not finish");
    }
  }

  const blocks = groupIntoBlocks(workout, added);
  return (
    <>
      <header className={styles.header}>
        <div>
          <p className="eyebrow">
            <span className={styles.live} aria-hidden /> In progress ·{" "}
            {formatDuration(workout.started_at, now)}
          </p>
          <h1>{workout.template_name ?? "Workout"}</h1>
        </div>
        <button className="btn btn-primary" onClick={finish}>
          Finish
        </button>
      </header>

      {restEndsAt !== null && (
        <RestTimer endsAt={restEndsAt} totalSeconds={REST_SECONDS} onChange={changeRest} />
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {blocks.map((block) => (
        <ExerciseLogger
          key={block.exercise_id}
          block={block}
          units={user.units}
          onLog={logSet}
          onDelete={deleteSet}
        />
      ))}

      {picking ? (
        <div className="card form">
          <div className={styles.pickerHeader}>
            <h2>Add exercise</h2>
            <button className="btn" onClick={() => setPicking(false)}>
              Close
            </button>
          </div>
          <ExercisePicker
            onPick={(exercise) => {
              const next = [...added, { id: exercise.id, name: exercise.name }];
              setAdded(next);
              persist({ added: next });
              setPicking(false);
            }}
          />
        </div>
      ) : (
        <button className={`btn btn-lg btn-block ${styles.addExercise}`} onClick={() => setPicking(true)}>
          <PlusIcon size={20} /> Add exercise
        </button>
      )}
    </>
  );
}
