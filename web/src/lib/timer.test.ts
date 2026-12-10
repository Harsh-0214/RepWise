import { test } from "node:test";
import assert from "node:assert/strict";
import { formatClock, formatDuration, secondsLeft } from "./timer.ts";

test("secondsLeft counts down and stops at zero", () => {
  assert.equal(secondsLeft(10_000, 0), 10);
  assert.equal(secondsLeft(10_000, 9_001), 1); // rounds up: 0.999s left still shows 1
  assert.equal(secondsLeft(10_000, 20_000), 0);
});

test("formatClock", () => {
  assert.equal(formatClock(90), "1:30");
  assert.equal(formatClock(5), "0:05");
  assert.equal(formatClock(0), "0:00");
});

test("formatDuration", () => {
  const start = "2026-01-01T10:00:00Z";
  const startMs = Date.parse(start);
  assert.equal(formatDuration(start, startMs + 42 * 60000), "42 min");
  assert.equal(formatDuration(start, startMs + 65 * 60000), "1 h 05 min");
});
