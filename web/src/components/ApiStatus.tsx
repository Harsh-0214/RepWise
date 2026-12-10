"use client";

// Calls the API's /health endpoint from the browser to prove the frontend can reach the backend.
import { useEffect, useState } from "react";

type Status = "checking" | "ok" | "down";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export function ApiStatus() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    fetch(`${API_URL}/health`)
      .then((res) => setStatus(res.ok ? "ok" : "down"))
      .catch(() => setStatus("down"));
  }, []);

  const label = {
    checking: "Checking API…",
    ok: "API is up",
    down: "API is unreachable",
  }[status];

  const color = {
    checking: "bg-gray-400",
    ok: "bg-green-500",
    down: "bg-red-500",
  }[status];

  return (
    <p className="flex items-center gap-2 text-sm" role="status">
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${color}`} aria-hidden />
      {label}
    </p>
  );
}
