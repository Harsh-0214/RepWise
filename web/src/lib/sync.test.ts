import { test } from "node:test";
import assert from "node:assert/strict";
import { isRetryable, mergePending, pendingId, retryDelay, type PendingSet } from "./sync.ts";
import type { WorkoutSet } from "./types.ts";

test("only temporary failures are retried", () => {
  for (const status of [0, 408, 429, 500, 502, 503]) assert.equal(isRetryable(status), true);
  for (const status of [400, 401, 404, 409, 422]) assert.equal(isRetryable(status), false);
});

test("retry delay doubles and is capped", () => {
  assert.deepEqual([0, 1, 2, 3].map(retryDelay), [2000, 4000, 8000, 16000]);
  assert.equal(retryDelay(20), 60_000);
});

test("pending ids are negative and stable", () => {
  const id = pendingId("6f1c1f0e-7a0b-4a3e-9d5e-2b7c1a9e0f11");
  assert.ok(id < 0);
  assert.equal(id, pendingId("6f1c1f0e-7a0b-4a3e-9d5e-2b7c1a9e0f11"));
  assert.notEqual(id, pendingId("00000000-0000-4000-8000-000000000000"));
});

const saved = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 1,
  exercise_id: 7,
  exercise_name: "Back Squat",
  muscle_group: "quads",
  set_number: 1,
  weight_kg: 100,
  reps: 5,
  rpe: null,
  is_warmup: false,
  completed_at: "2026-12-10T10:00:00Z",
  client_id: "a",
  ...over,
});

const queued = (over: Partial<PendingSet>): PendingSet => ({
  client_id: "b",
  workout_id: 3,
  exercise_id: 7,
  exercise_name: "Back Squat",
  weight_kg: 100,
  reps: 5,
  rpe: null,
  is_warmup: false,
  completed_at: "2026-12-10T10:03:00Z",
  ...over,
});

test("pending sets are added after saved ones and numbered", () => {
  const merged = mergePending([saved({})], [queued({})]);
  assert.equal(merged.length, 2);
  assert.equal(merged[1].pending, true);
  assert.deepEqual(
    merged.map((s) => s.set_number),
    [1, 2],
  );
});

test("a pending set the server already has is not shown twice", () => {
  const merged = mergePending([saved({ client_id: "b" })], [queued({ client_id: "b" })]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].pending, undefined);
});
