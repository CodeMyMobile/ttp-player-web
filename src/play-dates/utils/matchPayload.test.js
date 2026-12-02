import assert from "node:assert/strict";
import test from "node:test";

import { buildMatchUpdatePayload } from "./matchPayload.js";

const base = { startDateTime: "2026-12-05T23:00:00.000Z", locationText: "Penmar Rec Center" };

test("notes for players are sent for private matches too, and can be cleared", () => {
  assert.equal(buildMatchUpdatePayload({ ...base, isOpenMatch: false, notes: "Courts 3 and 4, park on Rose Ave" }).notes, "Courts 3 and 4, park on Rose Ave");
  assert.equal(buildMatchUpdatePayload({ ...base, isOpenMatch: true, notes: "" }).notes, "");
  assert.equal("notes" in buildMatchUpdatePayload({ ...base, isOpenMatch: false }), false);
  // The level is still only an open match's.
  assert.equal("skill_level_min" in buildMatchUpdatePayload({ ...base, isOpenMatch: false, skillLevel: "4.5" }), false);
});
