import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressView } from "./ProgressView";

export const metadata: Metadata = { title: "Progress · Repwise" };

export default function ProgressPage() {
  return (
    <main className="page">
      <h1>Progress</h1>
      {/* ProgressView reads ?exercise= from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <ProgressView />
      </Suspense>
    </main>
  );
}
