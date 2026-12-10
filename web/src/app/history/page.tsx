import type { Metadata } from "next";
import { WorkoutHistory } from "./WorkoutHistory";

export const metadata: Metadata = { title: "History · Repwise" };

export default function HistoryPage() {
  return (
    <main className="page">
      <h1>History</h1>
      <WorkoutHistory />
    </main>
  );
}
