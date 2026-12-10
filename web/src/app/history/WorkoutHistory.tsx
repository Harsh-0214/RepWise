"use client";

// Past workouts, newest first, 20 at a time with a "Load more" button (the API paginates).
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChartIcon, ChevronIcon, DumbbellIcon } from "@/components/icons";
import { RequireAuth } from "@/components/RequireAuth";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { formatDuration } from "@/lib/timer";
import { formatWeight } from "@/lib/units";
import type { WorkoutSummary } from "@/lib/types";
import styles from "./history.module.css";

const PAGE_SIZE = 20;

export function WorkoutHistory() {
  const [workouts, setWorkouts] = useState<WorkoutSummary[] | null>(null);
  const [hasMore, setHasMore] = useState(false);

  async function load(offset: number) {
    const page = await api<WorkoutSummary[]>(`/workouts?limit=${PAGE_SIZE}&offset=${offset}`);
    setWorkouts((list) => [...(offset === 0 ? [] : (list ?? [])), ...page]);
    setHasMore(page.length === PAGE_SIZE);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first page on mount
    load(0);
  }, []);

  return (
    <RequireAuth>
      {(user) => (
        <>
          <Link href="/progress" className={`card span-all ${styles.progressLink}`}>
            <ChartIcon />
            <span>
              <strong>Progress and records</strong>
              <span className="muted">Estimated 1RM, PRs and weekly volume</span>
            </span>
            <ChevronIcon />
          </Link>
          {workouts === null ? (
            <div className="skeleton" />
          ) : workouts.length === 0 ? (
            <div className={`card span-all ${styles.empty}`}>
              <DumbbellIcon size={28} />
              <p>No finished workouts yet. Your sessions will show up here.</p>
              <Link href="/workout" className="btn btn-primary">
                Start a workout
              </Link>
            </div>
          ) : (
            <ul className={`span-all ${styles.list}`}>
              {workouts.map((w) => (
                <li key={w.id}>
                  <Link href={`/history/${w.id}`} className={`card ${styles.item}`}>
                    <div className={styles.itemTop}>
                      <strong>{w.template_name ?? "Workout"}</strong>
                      <span className="muted">{dateTime(w.started_at)}</span>
                    </div>
                    <span className={styles.names}>{w.exercise_names.join(" · ")}</span>
                    <span className={styles.pills}>
                      {w.ended_at && (
                        <span>{formatDuration(w.started_at, Date.parse(w.ended_at))}</span>
                      )}
                      <span>{w.set_count} sets</span>
                      <span>{formatWeight(w.volume_kg, user.units)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {hasMore && (
            <button className="btn span-all" onClick={() => load(workouts?.length ?? 0)}>
              Load more
            </button>
          )}
        </>
      )}
    </RequireAuth>
  );
}
