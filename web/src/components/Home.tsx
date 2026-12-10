"use client";

// The home page: a pitch for visitors, a dashboard for signed-in users.
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { dateTime, recentWeekStarts } from "@/lib/format";
import { formatDuration } from "@/lib/timer";
import { fromKg } from "@/lib/units";
import type { User, Workout, WorkoutSummary } from "@/lib/types";
import { ApiStatus } from "./ApiStatus";
import { useAuth } from "./AuthProvider";
import { ChartIcon, ChevronIcon, DumbbellIcon, HeartIcon, ListIcon, SparkIcon } from "./icons";
import { Logo } from "./Logo";
import { Skeletons } from "./RequireAuth";
import styles from "./Home.module.css";

export function Home() {
  const { user, loading } = useAuth();
  if (loading) return <Skeletons />;
  return user ? <Dashboard user={user} /> : <Landing />;
}

function Landing() {
  return (
    <div className={styles.landing}>
      <Logo size={36} />
      <div className={styles.hero}>
        <p className="eyebrow">Gym and health tracker</p>
        <h1 className={styles.heroTitle}>
          Lift. Log. <span>Progress.</span>
        </h1>
        <p className={styles.heroText}>
          Log a set in one tap, see every personal record, and get a weekly coach report built
          on your own numbers.
        </p>
      </div>
      <ul className={styles.features}>
        <li>
          <DumbbellIcon /> Fast set logging with a rest timer
        </li>
        <li>
          <ChartIcon /> Records, estimated 1RM and weekly volume
        </li>
        <li>
          <HeartIcon /> Bodyweight, sleep and water with 7-day trends
        </li>
        <li>
          <ListIcon /> 130+ exercises, plus your own
        </li>
      </ul>
      <div className="stack">
        <Link href="/register" className="btn btn-primary btn-lg btn-block">
          Get started, it&apos;s free
        </Link>
        <Link href="/login" className="btn btn-lg btn-block">
          Log in
        </Link>
      </div>
      <ApiStatus />
    </div>
  );
}

function Dashboard({ user }: { user: User }) {
  const [active, setActive] = useState<Workout | null | undefined>(undefined);
  const [week, setWeek] = useState<WorkoutSummary[] | null>(null);
  const [latest, setLatest] = useState<WorkoutSummary | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    const monday = recentWeekStarts(new Date(), 1)[0];
    api<Workout | null>("/workouts/active").then(setActive);
    api<WorkoutSummary[]>(`/workouts?from=${monday}&limit=100`).then(setWeek);
    api<WorkoutSummary[]>("/workouts?limit=1").then((list) => setLatest(list[0] ?? null));
  }, []);

  const today = new Date().toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const sets = week?.reduce((sum, w) => sum + w.set_count, 0) ?? 0;
  const volume = week?.reduce((sum, w) => sum + w.volume_kg, 0) ?? 0;

  return (
    <>
      <header>
        <p className="eyebrow">{today}</p>
        <h1 className={styles.greeting}>Hi, {user.display_name}</h1>
      </header>

      {active === undefined ? (
        <div className="skeleton" />
      ) : (
        <Link href="/workout" className={styles.cta}>
          <span className={styles.ctaIcon}>
            <DumbbellIcon size={26} />
          </span>
          <span className={styles.ctaText}>
            <strong>{active ? "Continue workout" : "Start a workout"}</strong>
            <span>
              {active
                ? `${active.template_name ?? "Workout"} · ${formatDuration(active.started_at, now)} · ${active.sets.length} sets`
                : "Empty or from a template"}
            </span>
          </span>
          <ChevronIcon />
        </Link>
      )}

      <section>
        <h3 className={styles.sectionTitle}>This week</h3>
        <div className={styles.stats}>
          <div className={styles.stat}>
            <strong className="num">{week ? week.length : "–"}</strong>
            <span>Workouts</span>
          </div>
          <div className={styles.stat}>
            <strong className="num">{week ? sets : "–"}</strong>
            <span>Sets</span>
          </div>
          <div className={styles.stat}>
            <strong className="num">
              {week ? Math.round(fromKg(volume, user.units)).toLocaleString("en") : "–"}
            </strong>
            <span>Volume ({user.units})</span>
          </div>
        </div>
      </section>

      {latest && (
        <section>
          <h3 className={styles.sectionTitle}>Last workout</h3>
          <Link href={`/history/${latest.id}`} className={`card ${styles.latest}`}>
            <span>
              <strong>{latest.template_name ?? "Workout"}</strong>
              <span className="muted">
                {dateTime(latest.started_at)} · {latest.set_count} sets
              </span>
            </span>
            <ChevronIcon />
          </Link>
        </section>
      )}

      <nav className={styles.quick} aria-label="Shortcuts">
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
    </>
  );
}
