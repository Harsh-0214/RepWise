import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressView } from "./ProgressView";

export const metadata: Metadata = { title: "Progress · Repwise" };

export default function ProgressPage() {
  return (
    <main className="page page-wide">
      <header>
        <p className="eyebrow">Your numbers</p>
        <h1>Progress</h1>
      </header>
      {/* ProgressView reads ?exercise= from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<div className="skeleton" />}>
        <ProgressView />
      </Suspense>
    </main>
  );
}
