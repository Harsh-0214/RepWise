import { test } from "node:test";
import assert from "node:assert/strict";
import { formatWeight, fromKg, toKg, weightStep } from "./units.ts";

test("kg values pass through unchanged", () => {
  assert.equal(fromKg(102.5, "kg"), 102.5);
  assert.equal(toKg(102.5, "kg"), 102.5);
});

test("pounds round-trip without drifting", () => {
  for (const lb of [45, 135, 225, 315, 2.5, 0]) {
    assert.equal(fromKg(toKg(lb, "lb"), "lb"), lb);
  }
});

test("converts known values", () => {
  assert.equal(toKg(100, "lb"), 45.359);
  assert.equal(fromKg(100, "lb"), 220.5);
});

test("formatWeight and weightStep", () => {
  assert.equal(formatWeight(60, "kg"), "60 kg");
  assert.equal(formatWeight(toKg(135, "lb"), "lb"), "135 lb");
  assert.equal(weightStep("kg"), 2.5);
  assert.equal(weightStep("lb"), 5);
});
