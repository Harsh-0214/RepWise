import type { Metadata } from "next";
import { ExerciseLibrary } from "./ExerciseLibrary";

export const metadata: Metadata = { title: "Exercises · Repwise" };

export default function ExercisesPage() {
  return (
    <main className="page">
      <h1>Exercises</h1>
      <ExerciseLibrary />
    </main>
  );
}
