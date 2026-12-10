import { test } from "node:test";
import assert from "node:assert/strict";
import { labelize } from "./format.ts";

test("labelize turns API values into labels", () => {
  assert.equal(labelize("full_body"), "Full body");
  assert.equal(labelize("chest"), "Chest");
  assert.equal(labelize("fat_loss"), "Fat loss");
});

import { recentWeekStarts, setsPerWeek, shortDate } from "./format.ts";

test("shortDate keeps the calendar day", () => {
  assert.equal(shortDate("2026-03-09"), "Mar 9");
});

test("recentWeekStarts returns Mondays, oldest first", () => {
  // Thursday 2026-12-10 -> its Monday is 2026-12-07
  assert.deepEqual(recentWeekStarts(new Date(2026, 11, 10), 3), [
    "2026-11-23",
    "2026-11-30",
    "2026-12-07",
  ]);
  // A Sunday belongs to the week that started the Monday before.
  assert.deepEqual(recentWeekStarts(new Date(2026, 11, 13), 1), ["2026-12-07"]);
});

test("setsPerWeek adds muscle groups together and fills empty weeks", () => {
  const rows = [
    { week_start: "2026-12-07", sets: 6 },
    { week_start: "2026-12-07", sets: 4 },
  ];
  assert.deepEqual(setsPerWeek(rows, ["2026-11-30", "2026-12-07"]), [
    { week_start: "2026-11-30", sets: 0 },
    { week_start: "2026-12-07", sets: 10 },
  ]);
});
