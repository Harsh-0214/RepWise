import type { Metadata } from "next";
import { WorkoutScreen } from "./WorkoutScreen";

export const metadata: Metadata = { title: "Workout · Repwise" };

export default function WorkoutPage() {
  return (
    <main className="page page-narrow">
      <WorkoutScreen />
    </main>
  );
}
