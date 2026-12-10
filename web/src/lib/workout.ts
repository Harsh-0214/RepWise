// Turns a workout's flat list of sets into one block per exercise, for the logging screen.
import type { TemplateExercise, Workout, WorkoutSet } from "./types.ts";

export type ExerciseBlock = {
  exercise_id: number;
  name: string;
  target: TemplateExercise | null; // the template's plan for this exercise, if any
  sets: WorkoutSet[];
};

/**
 * Order: the template's exercises first (in template order), then any other exercise in the
 * order it was first logged, then exercises the user added on screen but hasn't logged yet.
 */
export function groupIntoBlocks(
  workout: Pick<Workout, "sets" | "planned">,
  addedOnScreen: { id: number; name: string }[] = [],
): ExerciseBlock[] {
  const blocks = new Map<number, ExerciseBlock>();

  for (const plan of workout.planned) {
    blocks.set(plan.exercise_id, {
      exercise_id: plan.exercise_id,
      name: plan.name,
      target: plan,
      sets: [],
    });
  }
  for (const set of workout.sets) {
    if (!blocks.has(set.exercise_id)) {
      blocks.set(set.exercise_id, {
        exercise_id: set.exercise_id,
        name: set.exercise_name,
        target: null,
        sets: [],
      });
    }
    blocks.get(set.exercise_id)!.sets.push(set);
  }
  for (const exercise of addedOnScreen) {
    if (!blocks.has(exercise.id)) {
      blocks.set(exercise.id, {
        exercise_id: exercise.id,
        name: exercise.name,
        target: null,
        sets: [],
      });
    }
  }
  return [...blocks.values()];
}
