"use client";

// Rest timer shown after each logged set. It keeps the time the rest ends, so the count is
// right even after the screen was locked. When it hits zero the phone vibrates (if it can).
import { useEffect, useState } from "react";
import { formatClock, secondsLeft } from "@/lib/timer";
import styles from "./RestTimer.module.css";

type Props = {
  endsAt: number;
  onChange: (endsAt: number | null) => void;
};

export function RestTimer({ endsAt, onChange }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const left = secondsLeft(endsAt, now);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left === 0) navigator.vibrate?.([200, 100, 200]);
  }, [left]);

  return (
    <div className={`${styles.timer} ${left === 0 ? styles.done : ""}`} role="timer">
      <span className={styles.label}>{left === 0 ? "Rest over" : "Rest"}</span>
      <span className={styles.clock} aria-live="off">
        {formatClock(left)}
      </span>
      <button className="btn" onClick={() => onChange(Math.max(Date.now(), endsAt - 15_000))}>
        −15s
      </button>
      <button className="btn" onClick={() => onChange(Math.max(Date.now(), endsAt) + 15_000)}>
        +15s
      </button>
      <button className="btn" onClick={() => onChange(null)} aria-label="Close timer">
        ✕
      </button>
    </div>
  );
}
