import assert from "node:assert/strict";
import test from "node:test";

import type { CircleMember } from "../../utils/circleMembers";
import { inviteCandidates, inviteSummary, matchesSearch } from "./classInviteModel";

const member = (id: number, name: string, level: number | null, role: "player" | "coach" = "player"): CircleMember => ({
  id,
  full_name: name,
  profile_picture: null,
  role,
  level,
  level_source: "self",
  added_at: null,
});

test("candidates: players not already going, level fits first, then by name", () => {
  const list = inviteCandidates(
    [member(1, "Zoe Park", 4.5), member(2, "Ana Diaz", 3.0), member(3, "Coach Sam", 5.0, "coach"), member(4, "Bo Chen", null), member(5, "Kate Moss", 4.0)],
    { min: 4, max: 7, label: "4.0+" },
    [5],
  );
  assert.deepEqual(list.map((c) => [c.name, c.fits]), [["Zoe Park", true], ["Ana Diaz", false], ["Bo Chen", false]]);
  assert.equal(list[0].firstName, "Zoe");
  // An all-levels class fits anyone with a level.
  assert.deepEqual(inviteCandidates([member(2, "Ana Diaz", 3.0)], null, []).map((c) => c.fits), [true]);
});

test("search by name", () => {
  const [ana] = inviteCandidates([member(2, "Ana Diaz", 3.0)], null, []);
  assert.equal(matchesSearch(ana, "ana d"), true);
  assert.equal(matchesSearch(ana, "bo"), false);
});

test("what happened, in words", () => {
  const byId = new Map([[1, "Ana"], [2, "Bo"], [3, "Cy"], [4, "Di"]]);
  assert.equal(
    inviteSummary({ invited: [1, 2, 3], already_booked: [4], already_invited: [] }, byId),
    "Invited Ana, Bo and Cy. Di is already booked.",
  );
  assert.equal(inviteSummary({ invited: [], already_booked: [], already_invited: [1, 2] }, byId), "Ana and Bo were invited before.");
  assert.equal(inviteSummary({ invited: [], already_booked: [], already_invited: [] }, byId), "Nobody new to invite.");
});
