import { test } from "node:test";
import assert from "node:assert/strict";
import { formatTarget, parseDaysPerWeek, reasonLabel } from "./coach.ts";

test("formatTarget shows the weight in the user's unit", () => {
  assert.equal(formatTarget(62.5, 8, 3, "kg"), "62.5 kg × 8 reps × 3 sets");
  assert.equal(formatTarget(102.058, 5, 3, "lb"), "225 lb × 5 reps × 3 sets");
});

test("formatTarget handles no history and bodyweight lifts", () => {
  assert.equal(formatTarget(null, 10, 3, "kg"), "Your pick × 10 reps × 3 sets");
  assert.equal(formatTarget(0, 9, 3, "lb"), "Bodyweight × 9 reps × 3 sets");
});

test("reasonLabel", () => {
  assert.equal(reasonLabel("deload"), "Deload");
  assert.equal(reasonLabel("add_weight"), "Add weight");
});

test("parseDaysPerWeek falls back to 3 for anything odd", () => {
  assert.equal(parseDaysPerWeek("4"), 4);
  assert.equal(parseDaysPerWeek(null), 3);
  assert.equal(parseDaysPerWeek("9"), 3);
  assert.equal(parseDaysPerWeek("2.5"), 3);
});
