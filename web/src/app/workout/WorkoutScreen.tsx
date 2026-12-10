"use client";

// The gym screen. With no workout running it offers "start"; with one running it shows each
// exercise with its sets, the rest timer, and Finish.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExerciseLogger, type NewSet } from "@/components/ExerciseLogger";
import { ExercisePicker } from "@/components/ExercisePicker";
import { RequireAuth } from "@/components/RequireAuth";
import { RestTimer } from "@/components/RestTimer";
import { PlusIcon } from "@/components/icons";
import { api, send, ApiError } from "@/lib/api";
import { addPending, pendingFor, removePending } from "@/lib/outbox";
import { isRetryable, mergePending, pendingId, retryDelay, type PendingSet } from "@/lib/sync";
import { formatDuration } from "@/lib/timer";
import type { Template, User, Workout, WorkoutSet } from "@/lib/types";
import { groupIntoBlocks } from "@/lib/workout";
import styles from "./WorkoutScreen.module.css";

const REST_SECONDS = 90;
// The workout in progress as last seen from the server, so the screen opens offline.
const ACTIVE_KEY = "repwise:active-workout";

function rememberActive(workout: Workout | null) {
  if (workout) localStorage.setItem(ACTIVE_KEY, JSON.stringify(workout));
  else localStorage.removeItem(ACTIVE_KEY);
}

export function WorkoutScreen() {
  return <RequireAuth>{(user) => <ActiveOrStart user={user} />}</RequireAuth>;
}

function ActiveOrStart({ user }: { user: User }) {
  // undefined = still loading, null = no workout running
  const [workout, setWorkout] = useState<Workout | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Workout | null>("/workouts/active")
      .then((active) => {
        rememberActive(active);
        setWorkout(active);
      })
      .catch((err) => {
        const cached = localStorage.getItem(ACTIVE_KEY);
        if (err instanceof ApiError && err.status === 0 && cached) {
          setWorkout(JSON.parse(cached) as Workout); // offline: keep logging into it
        } else {
          setError(err instanceof ApiError ? err.message : "Could not load");
        }
      });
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

  // --- Offline-safe logging ---
  // Every set goes into the outbox (IndexedDB) first and shows on screen at once. flush()
  // then sends the outbox to the API. With no signal the sets wait on the phone and are sent
  // when the connection is back. Each set carries a client_id, so a set that is sent twice
  // (say the reply got lost) is still saved only once.
  const [pending, setPending] = useState<PendingSet[]>([]);
  const [online, setOnline] = useState(true);
  const flushing = useRef(false);
  const attempt = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(workout); // the newest workout, for flush() which runs over time
  useEffect(() => {
    latest.current = workout;
  }, [workout]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    clearTimeout(retryTimer.current);
    try {
      for (const item of await pendingFor(workout.id)) {
        try {
          const saved = await send<WorkoutSet>("POST", `/workouts/${workout.id}/sets`, {
            exercise_id: item.exercise_id,
            weight_kg: item.weight_kg,
            reps: item.reps,
            rpe: item.rpe,
            is_warmup: item.is_warmup,
            client_id: item.client_id,
            completed_at: item.completed_at,
          });
          await removePending(item.client_id);
          const current = latest.current;
          if (!current.sets.some((s) => s.id === saved.id)) {
            const next = { ...current, sets: [...current.sets, saved] };
            setWorkout(next);
            rememberActive(next);
          }
          setPending((list) => list.filter((p) => p.client_id !== item.client_id));
          attempt.current = 0;
        } catch (err) {
          const status = err instanceof ApiError ? err.status : 0;
          if (isRetryable(status)) {
            // Try again later, waiting longer each time.
            retryTimer.current = setTimeout(flush, retryDelay(attempt.current++));
            return;
          }
          // The server refused this set for good (for example the workout was deleted).
          await removePending(item.client_id);
          setPending((list) => list.filter((p) => p.client_id !== item.client_id));
          setError(err instanceof ApiError ? err.message : "Could not save a set");
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [workout.id, setWorkout]);

  useEffect(() => {
    pendingFor(workout.id).then((saved) => {
      setPending(saved);
      if (saved.length) flush();
    });
    const update = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) flush();
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      clearTimeout(retryTimer.current);
    };
  }, [workout.id, flush]);

  async function logSet(newSet: NewSet) {
    const exerciseName =
      workout.sets.find((s) => s.exercise_id === newSet.exercise_id)?.exercise_name ??
      workout.planned.find((p) => p.exercise_id === newSet.exercise_id)?.name ??
      added.find((a) => a.id === newSet.exercise_id)?.name ??
      "";
    const item: PendingSet = {
      ...newSet,
      client_id: crypto.randomUUID(),
      workout_id: workout.id,
      exercise_name: exerciseName,
      completed_at: new Date().toISOString(),
    };
    changeRest(Date.now() + REST_SECONDS * 1000);
    try {
      await addPending(item);
    } catch {
      setError("This browser can't store sets offline; they'll only save with a connection.");
    }
    setPending((list) => [...list, item]);
    setError(null);
    flush();
  }

  async function deleteSet(setId: number) {
    const queued = pending.find((p) => pendingId(p.client_id) === setId);
    if (queued) {
      // Not on the server yet: just take it out of the outbox.
      await removePending(queued.client_id);
      setPending((list) => list.filter((p) => p !== queued));
      return;
    }
    try {
      await send("DELETE", `/sets/${setId}`);
      const next = { ...workout, sets: workout.sets.filter((s) => s.id !== setId) };
      setWorkout(next);
      rememberActive(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete");
    }
  }

  async function finish() {
    if (pending.length > 0) {
      setError(
        `${pending.length} set${pending.length === 1 ? " is" : "s are"} still waiting to sync. ` +
          "Finish once you're back online.",
      );
      return;
    }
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
      rememberActive(null);
      setWorkout(null);
      router.push(hasSets ? `/history/${workout.id}` : "/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not finish");
    }
  }

  const blocks = groupIntoBlocks({ ...workout, sets: mergePending(workout.sets, pending) }, added);
  return (
    <>
      <header className={styles.header}>
        <div>
          <p className="eyebrow">
            <span className={styles.live} aria-hidden /> In progress ·{" "}
            {formatDuration(workout.started_at, now)}
          </p>
          <h1>{workout.template_name ?? "Workout"}</h1>
          {pending.length > 0 && (
            <p className={online ? styles.syncing : styles.offline} role="status">
              {online
                ? `Syncing ${pending.length} set${pending.length === 1 ? "" : "s"}…`
                : `Offline · ${pending.length} set${pending.length === 1 ? "" : "s"} saved on this phone`}
            </p>
          )}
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
