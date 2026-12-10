"use client";

// Past workouts, newest first, 20 at a time with a "Load more" button (the API paginates).
import Link from "next/link";
import { useEffect, useState } from "react";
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
          <Link href="/progress" className="btn btn-block">
            Progress charts and records
          </Link>
          {workouts === null ? (
            <p className="muted">Loading…</p>
          ) : workouts.length === 0 ? (
            <p className="muted">
              No finished workouts yet. <Link href="/workout">Start one</Link>.
            </p>
          ) : (
            <ul className={styles.list}>
              {workouts.map((w) => (
                <li key={w.id}>
                  <Link href={`/history/${w.id}`} className={`card ${styles.item}`}>
                    <div className={styles.itemTop}>
                      <strong>{w.template_name ?? "Workout"}</strong>
                      <span className="muted">{dateTime(w.started_at)}</span>
                    </div>
                    <span className="muted">
                      {w.ended_at && formatDuration(w.started_at, Date.parse(w.ended_at))} ·{" "}
                      {w.set_count} sets · {formatWeight(w.volume_kg, user.units)}
                    </span>
                    <span className={styles.names}>{w.exercise_names.join(", ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {hasMore && (
            <button className="btn" onClick={() => load(workouts?.length ?? 0)}>
              Load more
            </button>
          )}
        </>
      )}
    </RequireAuth>
  );
}
