import { test } from "node:test";
import assert from "node:assert/strict";
import { groupIntoBlocks } from "./workout.ts";
import type { TemplateExercise, WorkoutSet } from "./types.ts";

function set(id: number, exercise_id: number, exercise_name: string): WorkoutSet {
  return {
    id,
    exercise_id,
    exercise_name,
    muscle_group: "chest",
    set_number: 1,
    weight_kg: 50,
    reps: 5,
    rpe: null,
    is_warmup: false,
    completed_at: "2026-01-01T10:00:00Z",
  };
}

const plan = (exercise_id: number, name: string): TemplateExercise => ({
  exercise_id,
  name,
  muscle_group: "chest",
  position: 0,
  target_sets: 3,
  target_rep_min: 8,
  target_rep_max: 12,
});

test("planned exercises come first, even before any set is logged", () => {
  const blocks = groupIntoBlocks({
    planned: [plan(1, "Bench"), plan(2, "Press")],
    sets: [set(10, 3, "Curl"), set(11, 2, "Press")],
  });
  assert.deepEqual(
    blocks.map((b) => [b.name, b.sets.length]),
    [
      ["Bench", 0],
      ["Press", 1],
      ["Curl", 1],
    ],
  );
  assert.equal(blocks[0].target?.target_sets, 3);
  assert.equal(blocks[2].target, null);
});

test("exercises added on screen show up once, after logged ones", () => {
  const blocks = groupIntoBlocks({ planned: [], sets: [set(1, 5, "Squat")] }, [
    { id: 5, name: "Squat" },
    { id: 6, name: "Lunge" },
  ]);
  assert.deepEqual(
    blocks.map((b) => b.name),
    ["Squat", "Lunge"],
  );
});
