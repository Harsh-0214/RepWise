import type { Metadata } from "next";
import { ExerciseLibrary } from "./ExerciseLibrary";

export const metadata: Metadata = { title: "Exercises · Repwise" };

export default function ExercisesPage() {
  return (
    <main className="page page-narrow">
      <header>
        <p className="eyebrow">Library</p>
        <h1>Exercises</h1>
      </header>
      <ExerciseLibrary />
    </main>
  );
}
