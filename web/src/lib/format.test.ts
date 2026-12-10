import { test } from "node:test";
import assert from "node:assert/strict";
import { labelize } from "./format.ts";

test("labelize turns API values into labels", () => {
  assert.equal(labelize("full_body"), "Full body");
  assert.equal(labelize("chest"), "Chest");
  assert.equal(labelize("fat_loss"), "Fat loss");
});
