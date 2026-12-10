import { test } from "node:test";
import assert from "node:assert/strict";
import { linePath, linearScale, niceTicks } from "./chart.ts";

test("linearScale maps ends and middle, including flipped pixel ranges", () => {
  const y = linearScale([0, 100], [200, 0]); // SVG y grows downward, so bigger values go up
  assert.equal(y(0), 200);
  assert.equal(y(100), 0);
  assert.equal(y(50), 100);
});

test("linearScale with a single value puts it in the middle", () => {
  assert.equal(linearScale([5, 5], [0, 100])(5), 50);
});

test("niceTicks picks round numbers that cover the data", () => {
  assert.deepEqual(niceTicks(93, 127), [90, 100, 110, 120, 130]);
  const ticks = niceTicks(0, 1);
  assert.ok(ticks[0] <= 0 && ticks.at(-1)! >= 1);
  assert.ok(ticks.every((t) => Number.isFinite(t)));
});

test("niceTicks handles a flat series", () => {
  const ticks = niceTicks(100, 100);
  assert.ok(ticks[0] < 100 && ticks.at(-1)! > 100);
});

test("linePath", () => {
  assert.equal(
    linePath([
      { x: 0, y: 10 },
      { x: 5.25, y: 2 },
    ]),
    "M0.0 10.0 L5.3 2.0",
  );
});
