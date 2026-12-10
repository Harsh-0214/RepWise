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

import { litres, localISODate, signed } from "./format.ts";

test("localISODate uses the local calendar day", () => {
  assert.equal(localISODate(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("signed shows direction", () => {
  assert.equal(signed(0.44), "+0.4");
  assert.equal(signed(-1.25), "−1.3");
  assert.equal(signed(0.01), "0");
});

test("litres", () => {
  assert.equal(litres(2250), "2.25 L");
  assert.equal(litres(500), "0.5 L");
});
