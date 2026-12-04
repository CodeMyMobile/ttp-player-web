import assert from "node:assert/strict";
import test from "node:test";

import { levelSourceLabel, levelWithSource } from "./levelSource";

test("each source has a short label", () => {
  assert.equal(levelSourceLabel("results"), "from results");
  assert.equal(levelSourceLabel("self"), "self-rated");
  assert.equal(levelSourceLabel("quiz"), "quiz");
  assert.equal(levelSourceLabel("coach"), "coach-rated");
  assert.equal(levelSourceLabel("verified"), "verified");
  assert.equal(levelSourceLabel("something-new"), null);
  assert.equal(levelSourceLabel(null), null);
});

test("level with its source, the level alone, or nothing", () => {
  assert.equal(levelWithSource("5.0", "self"), "5.0 · self-rated");
  assert.equal(levelWithSource("4.5", "results"), "4.5 · from results");
  assert.equal(levelWithSource("4.0", undefined), "4.0");
  assert.equal(levelWithSource(null, "self"), null);
  assert.equal(levelWithSource("", "self"), null);
});

test("a verified level says so, whatever backs it", () => {
  assert.equal(levelWithSource("4.5", "results", true), "✓ 4.5 verified");
  assert.equal(levelWithSource("4.5", "vouched", true), "✓ 4.5 verified");
  assert.equal(levelWithSource("5.0", "self", false), "5.0 · self-rated");
  assert.equal(levelWithSource(null, "results", true), null);
  assert.equal(levelSourceLabel("vouched"), "vouched for");
});
