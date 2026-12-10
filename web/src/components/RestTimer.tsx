"use client";

// Rest timer shown after each logged set. It keeps the time the rest ends, so the count is
// right even after the screen was locked. When it hits zero the phone vibrates (if it can).
import { useEffect, useState } from "react";
import { formatClock, secondsLeft } from "@/lib/timer";
import styles from "./RestTimer.module.css";

type Props = {
  endsAt: number;
  /** Full length of this rest, for the progress bar. */
  totalSeconds: number;
  onChange: (endsAt: number | null) => void;
};

export function RestTimer({ endsAt, totalSeconds, onChange }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const left = secondsLeft(endsAt, now);
  const done = left === 0;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (done) navigator.vibrate?.([200, 100, 200]);
  }, [done]);

  const fraction = Math.min(1, left / Math.max(totalSeconds, left, 1));
  return (
    <div className={`${styles.timer} ${done ? styles.done : ""}`} role="timer">
      <div className={styles.bar} style={{ transform: `scaleX(${fraction})` }} aria-hidden />
      <div className={styles.content}>
        <span className={styles.label}>{done ? "Go!" : "Rest"}</span>
        <span className={`${styles.clock} num`} aria-live="off">
          {formatClock(left)}
        </span>
        <button
          className={styles.adjust}
          onClick={() => onChange(Math.max(Date.now(), endsAt - 15_000))}
          aria-label="15 seconds less"
        >
          −15
        </button>
        <button
          className={styles.adjust}
          onClick={() => onChange(Math.max(Date.now(), endsAt) + 15_000)}
          aria-label="15 seconds more"
        >
          +15
        </button>
        <button className={styles.adjust} onClick={() => onChange(null)} aria-label="Close timer">
          ✕
        </button>
      </div>
    </div>
  );
}
