import assert from "node:assert/strict";
import test from "node:test";

import { classSpotLimit, classSpotsLeft, spotsLeftLabel } from "./groupLessonSpots";

test("the limit: a positive whole number, else none", () => {
  assert.equal(classSpotLimit(8), 8);
  assert.equal(classSpotLimit("8"), 8);
  for (const value of [null, undefined, "", 0, "0", -1, 2.5, "abc"]) assert.equal(classSpotLimit(value), null);
});

test("spots left: the API's open_spots, else limit minus booked; none without a limit", () => {
  assert.equal(classSpotsLeft(8, 5, 0), 5);
  assert.equal(classSpotsLeft(8, undefined, 3), 5);
  assert.equal(classSpotsLeft(8, -2, 3), 0);
  assert.equal(classSpotsLeft(4, undefined, 9), 0);
  // No limit, and the API sends open_spots null for it (Number(null) would be 0, i.e. "Full").
  assert.equal(classSpotsLeft(null, null, 12), null);
  assert.equal(classSpotsLeft(0, null, 0), null);
  // open_spots null with a limit: worked out from the limit.
  assert.equal(classSpotsLeft(6, null, 2), 4);
});

test("labels", () => {
  assert.equal(spotsLeftLabel(3), "3 spots left");
  assert.equal(spotsLeftLabel(1), "1 spot left");
  assert.equal(spotsLeftLabel(0), "0 spots left");
  assert.equal(spotsLeftLabel(null), null);
});
