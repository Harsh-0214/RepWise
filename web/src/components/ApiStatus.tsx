"use client";

// Calls the API's /health endpoint from the browser to prove the frontend can reach the backend.
import { useEffect, useState } from "react";
import styles from "./ApiStatus.module.css";

type Status = "checking" | "ok" | "down";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

const LABELS: Record<Status, string> = {
  checking: "Checking API…",
  ok: "API is up",
  down: "API is unreachable",
};

export function ApiStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((res) => setStatus(res.ok ? "ok" : "down"))
      .catch(() => setStatus("down"));
  }, []);

  return (
    <p className={styles.status} role="status">
      <span className={`${styles.dot} ${styles[status]}`} aria-hidden />
      {LABELS[status]}
    </p>
  );
}
