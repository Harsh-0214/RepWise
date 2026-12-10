import type { Metadata } from "next";
import { WorkoutHistory } from "./WorkoutHistory";

export const metadata: Metadata = { title: "History · Repwise" };

export default function HistoryPage() {
  return (
    <main className="page page-wide">
      <header>
        <p className="eyebrow">Every session</p>
        <h1>History</h1>
      </header>
      <WorkoutHistory />
    </main>
  );
}
