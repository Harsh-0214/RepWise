import { test } from "node:test";
import assert from "node:assert/strict";
import { activityGrid, greeting, nextTemplate, weekStreak } from "./dashboard.ts";

// Thursday 10 Dec 2026, noon local time. Its week starts Monday 7 Dec.
const today = new Date(2026, 11, 10, 12);
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 18).toISOString();

test("weekStreak counts weeks in a row with a workout", () => {
  assert.equal(weekStreak([], today), 0);
  assert.equal(weekStreak([at(2026, 12, 8), at(2026, 12, 1), at(2026, 11, 24)], today), 3);
  // A gap week ends the streak.
  assert.equal(weekStreak([at(2026, 12, 8), at(2026, 11, 24)], today), 1);
});

test("weekStreak doesn't break before this week is over", () => {
  // Nothing yet this week, but last week and the one before had workouts.
  assert.equal(weekStreak([at(2026, 12, 4), at(2026, 11, 25)], today), 2);
  // Nothing this week or last week: the streak is gone.
  assert.equal(weekStreak([at(2026, 11, 25)], today), 0);
});

test("activityGrid builds week columns, Monday first, with counts", () => {
  const grid = activityGrid([at(2026, 12, 8), at(2026, 12, 8), at(2026, 11, 30)], today, 2);
  assert.equal(grid.length, 2);
  assert.equal(grid[0][0].date, "2026-11-30");
  assert.equal(grid[0][0].count, 1);
  assert.equal(grid[1][1].date, "2026-12-08");
  assert.equal(grid[1][1].count, 2);
  assert.equal(grid[1][3].future, false); // today
  assert.equal(grid[1][4].future, true);
});

test("nextTemplate suggests the template done least recently", () => {
  const t = [{ name: "Push" }, { name: "Pull" }, { name: "Legs" }];
  assert.equal(nextTemplate([], ["Push"]), null);
  assert.equal(nextTemplate(t, ["Legs", "Pull", "Push"])?.name, "Push");
  assert.equal(nextTemplate(t, ["Push", null, "Pull"])?.name, "Legs"); // never done wins
});

test("greeting follows the time of day", () => {
  assert.equal(greeting(new Date(2026, 0, 1, 8)), "Morning");
  assert.equal(greeting(new Date(2026, 0, 1, 14)), "Afternoon");
  assert.equal(greeting(new Date(2026, 0, 1, 21)), "Evening");
  assert.equal(greeting(new Date(2026, 0, 1, 2)), "Late one");
});
