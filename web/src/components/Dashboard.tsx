"use client";

// The signed-in home screen: what to train today, the streak, this week's numbers and the
// latest personal records. On a phone the cards stack; on a laptop they form a board.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, send } from "@/lib/api";
import { activityGrid, greeting, nextTemplate, weekStreak } from "@/lib/dashboard";
import { dateTime, localISODate, recentWeekStarts, shortDate } from "@/lib/format";
import { formatDuration } from "@/lib/timer";
import { fromKg } from "@/lib/units";
import type { RecentRecord, Template, User, Workout, WorkoutSummary } from "@/lib/types";
import {
  ArrowIcon,
  ChartIcon,
  ChevronIcon,
  DumbbellIcon,
  FlameIcon,
  HeartIcon,
  ListIcon,
  SparkIcon,
  TrophyIcon,
} from "./icons";
import { Barbell, Plate, TrophyArt } from "./Illustrations";
import styles from "./Dashboard.module.css";

export function Dashboard({ user }: { user: User }) {
  const router = useRouter();
  const [active, setActive] = useState<Workout | null | undefined>(undefined);
  const [workouts, setWorkouts] = useState<WorkoutSummary[] | null>(null);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [records, setRecords] = useState<RecentRecord[] | null>(null);
  const [starting, setStarting] = useState(false);
  const [now] = useState(() => new Date());

  useEffect(() => {
    api<Workout | null>("/workouts/active").then(setActive, () => setActive(null));
    api<WorkoutSummary[]>("/workouts?limit=100").then(setWorkouts, () => setWorkouts([]));
    api<Template[]>("/templates").then(setTemplates, () => setTemplates([]));
    api<RecentRecord[]>("/progress/records?limit=4").then(setRecords, () => setRecords([]));
  }, []);

  const times = workouts?.map((w) => w.started_at) ?? [];
  const streak = weekStreak(times, now);
  const grid = activityGrid(times, now, 14);
  const [lastMonday, thisMonday] = recentWeekStarts(now, 2);
  const weekOf = (w: WorkoutSummary) => recentWeekStarts(new Date(w.started_at), 1)[0];
  const thisWeek = workouts?.filter((w) => weekOf(w) === thisMonday) ?? [];
  const lastWeek = workouts?.filter((w) => weekOf(w) === lastMonday) ?? [];
  const up = nextTemplate(templates ?? [], workouts?.map((w) => w.template_name) ?? []);
  const latest = workouts?.[0];
  const todayIso = localISODate(now);
  const units = user.units;

  async function start(templateId?: number) {
    setStarting(true);
    try {
      await send("POST", "/workouts", templateId ? { template_id: templateId } : {});
    } catch (error) {
      // 409: a workout is already open, so just go to it.
      if (!(error instanceof ApiError && error.status === 409)) {
        setStarting(false);
        return;
      }
    }
    router.push("/workout");
  }

  const dateLine = now.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" });

  return (
    <main className={`page ${styles.page}`}>
      <header className={styles.header}>
        <div>
          <p className="eyebrow">{dateLine}</p>
          <h1 className={styles.hello}>
            {greeting(now)}, <span>{user.display_name}</span>.
          </h1>
        </div>
        {workouts && streak > 0 && (
          <p className={styles.streakPill}>
            <FlameIcon size={18} />
            <span>
              <span className="num">{streak}</span>-week streak
            </span>
          </p>
        )}
      </header>

      <div className={`${styles.board} rise`}>
        {/* ---- Today ---- */}
        <section className={styles.today} style={{ "--i": 0 } as React.CSSProperties}>
          <Plate className={styles.todayPlate} label={units === "lb" ? "45" : "20"} />
          {active === undefined || templates === null ? (
            <div className={styles.todayBody} aria-busy="true">
              <p className={styles.todayEyebrow}>Today</p>
              <h2 className={styles.todayTitle}>Loading…</h2>
            </div>
          ) : active ? (
            <div className={styles.todayBody}>
              <p className={styles.todayEyebrow}>
                <span className={styles.liveDot} /> In progress
              </p>
              <h2 className={styles.todayTitle}>{active.template_name ?? "Workout"}</h2>
              <p className={styles.todayMeta}>
                {formatDuration(active.started_at, now.getTime())} in · {active.sets.length} sets
                logged
              </p>
              <Link href="/workout" className={styles.todayBtn}>
                Continue workout <ArrowIcon size={20} />
              </Link>
            </div>
          ) : up ? (
            <div className={styles.todayBody}>
              <p className={styles.todayEyebrow}>Up next</p>
              <h2 className={styles.todayTitle}>{up.name}</h2>
              <ul className={styles.todayLifts}>
                {up.exercises.slice(0, 4).map((e) => (
                  <li key={e.exercise_id}>
                    {e.name}{" "}
                    <span>
                      {e.target_sets}×{e.target_rep_min}–{e.target_rep_max}
                    </span>
                  </li>
                ))}
              </ul>
              <div className={styles.todayActions}>
                <button
                  type="button"
                  className={styles.todayBtn}
                  onClick={() => start(up.id)}
                  disabled={starting}
                >
                  {starting ? "Starting…" : `Start ${up.name}`} <ArrowIcon size={20} />
                </button>
                <Link href="/workout" className={styles.todayAlt}>
                  Something else
                </Link>
              </div>
            </div>
          ) : (
            <div className={styles.todayBody}>
              <p className={styles.todayEyebrow}>Today</p>
              <h2 className={styles.todayTitle}>
                {latest ? "Ready when you are" : "The bar is loaded"}
              </h2>
              <p className={styles.todayMeta}>
                {latest
                  ? "Start an empty workout, or save a template to get a plan here."
                  : "Your first set is one tap away."}
              </p>
              <button
                type="button"
                className={styles.todayBtn}
                onClick={() => start()}
                disabled={starting}
              >
                {starting ? "Starting…" : "Start a workout"} <ArrowIcon size={20} />
              </button>
            </div>
          )}
        </section>

        {/* ---- Streak and activity ---- */}
        <section className={`card ${styles.streak}`} style={{ "--i": 1 } as React.CSSProperties}>
          <div className={styles.cardHead}>
            <h3>Consistency</h3>
            <FlameIcon size={20} />
          </div>
          <p className={styles.bigNumber}>
            <strong className="num">{workouts ? streak : "–"}</strong>
            <span>{streak === 1 ? "week" : "weeks"} in a row</span>
          </p>
          <div
            className={styles.grid}
            role="img"
            aria-label={`${times.length} workouts in the last 14 weeks`}
          >
            {grid.map((week) => (
              <div key={week[0].date} className={styles.gridWeek}>
                {week.map((day) => (
                  <span
                    key={day.date}
                    title={day.future ? undefined : `${shortDate(day.date)}: ${day.count}`}
                    className={`${styles.cell} ${day.count ? styles.cellOn : ""} ${day.future ? styles.cellFuture : ""} ${day.date === todayIso ? styles.cellToday : ""}`}
                  />
                ))}
              </div>
            ))}
          </div>
          <p className={styles.fine}>
            {streak > 0
              ? "Train once this week to keep it going."
              : "One workout this week starts a streak."}
          </p>
        </section>

        {/* ---- This week ---- */}
        <section className={`card ${styles.week}`} style={{ "--i": 2 } as React.CSSProperties}>
          <div className={styles.cardHead}>
            <h3>This week</h3>
            <Link href="/progress" className={styles.more}>
              Progress <ChevronIcon size={16} />
            </Link>
          </div>
          <div className={styles.stats}>
            <Stat
              label="Workouts"
              value={thisWeek.length}
              before={lastWeek.length}
              ready={!!workouts}
            />
            <Stat
              label="Sets"
              value={sum(thisWeek, (w) => w.set_count)}
              before={sum(lastWeek, (w) => w.set_count)}
              ready={!!workouts}
            />
            <Stat
              label={`Volume, ${units}`}
              value={Math.round(
                fromKg(
                  sum(thisWeek, (w) => w.volume_kg),
                  units,
                ),
              )}
              before={Math.round(
                fromKg(
                  sum(lastWeek, (w) => w.volume_kg),
                  units,
                ),
              )}
              ready={!!workouts}
            />
          </div>
        </section>

        {/* ---- Records ---- */}
        <section className={`card ${styles.records}`} style={{ "--i": 3 } as React.CSSProperties}>
          <div className={styles.cardHead}>
            <h3>Recent records</h3>
            <TrophyIcon size={20} />
          </div>
          {records === null ? (
            <div className="skeleton" />
          ) : records.length === 0 ? (
            <div className={styles.empty}>
              <TrophyArt className={styles.emptyArt} />
              <p>
                <strong>No records yet.</strong> Beat your best on any lift and it lands here,
                trophy and all.
              </p>
            </div>
          ) : (
            <ul className={styles.recordList}>
              {records.map((r) => (
                <li key={`${r.exercise_id}-${r.workout_id}`}>
                  <Link href={`/progress?exercise=${r.exercise_id}`}>
                    <span className={styles.recordName}>
                      <strong>{r.name}</strong>
                      <span>
                        {fromKg(r.weight_kg, units)} {units} × {r.reps} · {shortDate(r.date)}
                      </span>
                    </span>
                    <span className={styles.recordGain}>
                      +{fromKg(r.estimated_1rm_kg - r.previous_best_kg, units).toFixed(1)}
                      <small>est. 1RM</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ---- Last workout ---- */}
        <section className={`${styles.last}`} style={{ "--i": 4 } as React.CSSProperties}>
          <h3 className={styles.sectionTitle}>Last workout</h3>
          {workouts === null ? (
            <div className="skeleton" />
          ) : latest ? (
            <Link href={`/history/${latest.id}`} className={`card ${styles.lastCard}`}>
              <span className={styles.lastIcon}>
                <DumbbellIcon size={22} />
              </span>
              <span className={styles.lastText}>
                <strong>{latest.template_name ?? "Workout"}</strong>
                <span className="muted">
                  {dateTime(latest.started_at)} · {latest.set_count} sets ·{" "}
                  {Math.round(fromKg(latest.volume_kg, units)).toLocaleString("en")} {units}
                </span>
                {latest.exercise_names.length > 0 && (
                  <span className={styles.lastLifts}>{latest.exercise_names.join(" · ")}</span>
                )}
              </span>
              <ChevronIcon />
            </Link>
          ) : (
            <div className={`card ${styles.empty}`}>
              <Barbell className={styles.emptyBar} />
              <p>Nothing logged yet. Your history starts with today&apos;s first set.</p>
            </div>
          )}
        </section>

        {/* ---- Shortcuts (phones only: the sidebar has these on a laptop) ---- */}
        <nav
          className={styles.quick}
          aria-label="Shortcuts"
          style={{ "--i": 5 } as React.CSSProperties}
        >
          <Link href="/coach" className={styles.tile}>
            <SparkIcon />
            Coach
          </Link>
          <Link href="/progress" className={styles.tile}>
            <ChartIcon />
            Progress
          </Link>
          <Link href="/health" className={styles.tile}>
            <HeartIcon />
            Log health
          </Link>
          <Link href="/exercises" className={styles.tile}>
            <ListIcon />
            Exercises
          </Link>
        </nav>
      </div>
    </main>
  );
}

function sum<T>(items: T[], pick: (item: T) => number): number {
  return items.reduce((total, item) => total + pick(item), 0);
}

/** One number with a small arrow comparing it to last week. */
function Stat({
  label,
  value,
  before,
  ready,
}: {
  label: string;
  value: number;
  before: number;
  ready: boolean;
}) {
  const diff = value - before;
  return (
    <div className={styles.stat}>
      <strong className="num">{ready ? value.toLocaleString("en") : "–"}</strong>
      <span>{label}</span>
      {ready && (before > 0 || value > 0) && (
        <em className={diff > 0 ? styles.up : diff < 0 ? styles.down : styles.flat}>
          {diff > 0 ? "▲" : diff < 0 ? "▼" : "="}{" "}
          {diff === 0 ? "same as" : Math.abs(diff).toLocaleString("en")}{" "}
          {diff === 0 ? "last week" : "vs last week"}
        </em>
      )}
    </div>
  );
}
