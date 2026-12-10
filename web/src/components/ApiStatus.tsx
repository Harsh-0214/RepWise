"use client";

// Calls the API's /health endpoint (through the /api rewrite) to prove the site can reach the backend.
import { useEffect, useState } from "react";
import styles from "./ApiStatus.module.css";

type Status = "checking" | "ok" | "down";

const LABELS: Record<Status, string> = {
  checking: "Checking server…",
  ok: "All systems running",
  down: "Server unreachable",
};

export function ApiStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    fetch("/api/health")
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
