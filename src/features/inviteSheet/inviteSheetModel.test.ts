import assert from "node:assert/strict";
import test from "node:test";

import { bundleOf, dayTimeLabel, excludedIds, matchLine, overSpotsLine, sendLabel, sentToast, spotsLeftLabel, spotsLeftOf } from "./inviteSheetModel";

const data = {
  match: {
    id: 527,
    host_id: 10,
    match_format: "dingles",
    start_date_time: "2026-12-05T23:00:00Z",
    timezone: "America/Los_Angeles",
    location_text: "Penmar Recreation Center, 1341 Lake St, Venice, CA",
    player_limit: 8,
    capacity: { confirmed: 7, limit: 8, open: 1 },
  },
  participants: [
    { player_id: 10, status: "hosting" },
    { player_id: 21, status: "confirmed" },
    { player_id: 22, status: "left" },
  ],
  invitees: [
    { id: 1, invitee_id: 92, status: "declined" },
    { id: 2, profile: { id: 98 }, status: "pending" },
  ],
};

test("who can't be invited again, and the spots", () => {
  const bundle = bundleOf(data)!;
  assert.deepEqual([...excludedIds(bundle)].sort((a, b) => a - b), [10, 21, 92, 98]);
  assert.equal(spotsLeftOf(bundle), 1);
  assert.equal(spotsLeftOf({ ...bundle, match: { ...bundle.match, capacity: undefined } }), 6);
  assert.equal(bundleOf(null), null);
  assert.equal(bundleOf({ match: { id: "x" } }), null);
  // Some responses nest the lists in the match.
  assert.equal(bundleOf({ match: { id: 3, participants: [{ player_id: 4, status: "confirmed" }] } })!.participants.length, 1);
});

test("the subline and lines", () => {
  const bundle = bundleOf(data)!;
  assert.equal(dayTimeLabel(bundle.match), "Sat 3:00 PM");
  assert.equal(matchLine(bundle.match), "Dingles · Sat 3:00 PM · Penmar Recreation Center");
  assert.equal(spotsLeftLabel(1), "1 spot left");
  assert.equal(spotsLeftLabel(3), "3 spots left");
  assert.equal(spotsLeftLabel(0), "Full");
  assert.equal(overSpotsLine(1, 1), null);
  assert.equal(overSpotsLine(3, 1), "Inviting 3 for 1 spot: the first to say yes gets it. The others can join the waitlist.");
  assert.equal(overSpotsLine(5, 2), "Inviting 5 for 2 spots: the first 2 to say yes get them. The others can join the waitlist.");
  assert.equal(sendLabel(3), "Send 3 invites");
  assert.equal(sendLabel(1), "Send 1 invite");
  assert.equal(sentToast(3), "3 invites sent. We'll let you know when someone says yes.");
  assert.equal(sentToast(1), "1 invite sent. We'll let you know when someone says yes.");
});

import { declinedIds, groupOptionLine, groupRecipients, inMatchIds, notifyPreview, textLabel } from "./inviteSheetModel";

test("text a group: who gets it, the counts and the message", () => {
  const bundle = bundleOf(data)!;
  assert.deepEqual([...inMatchIds(bundle)].sort((a, b) => a - b), [10, 21]);
  assert.deepEqual([...declinedIds(bundle)], [92]);
  // 10 in the group: the host, one already in, one who said no, one already texted, six new.
  const members = [10, 21, 92, 50, 51, 52, 53, 54, 55, 56];
  const counts = groupRecipients(members, bundle, new Set([50]));
  assert.deepEqual(counts, { total: 10, alreadyIn: 2, saidNo: 1, texted: 1, ids: [51, 52, 53, 54, 55, 56] });
  assert.equal(groupOptionLine(counts), "10 players · 2 already in · 1 said no · 1 already texted");
  assert.equal(groupOptionLine({ total: 7, alreadyIn: 0, saidNo: 0, texted: 0 }), "7 players");
  assert.equal(textLabel(8), "Text 8 players");
  assert.equal(textLabel(1), "Text 1 player");
  assert.equal(
    notifyPreview({ ...bundle.match, match_format: "Dingles" }, "Paul", "thetennisplan.com/#/m/…"),
    "Paul thought you might want to join this match: Dingles, Dec 5, 3:00 PM at Penmar Recreation Center, 1341 Lake St, Venice, CA. Tap to view: thetennisplan.com/#/m/…",
  );
});
