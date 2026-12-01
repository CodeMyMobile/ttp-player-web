import assert from "node:assert/strict";
import test from "node:test";

import type { CircleMatch } from "../../utils/homeCircle";
import { circleActivityRows, circleRows, circleWinRows, playersNearLine, shortWhen } from "./circleModel";

const NOW = new Date(2026, 11, 1, 9, 0); // Tue, Dec 1

const match = (over: Partial<CircleMatch> = {}): CircleMatch => ({
  match_id: 40,
  when_label: "Tue, Dec 1 · 2:00 PM",
  location: "Marina Racquet Club, 4400 Admiralty Way, Marina Del Rey, CA 90292, USA",
  format: "singles",
  spots_open: 1,
  host: { id: 7, full_name: "Federico Gomez" },
  people: [{ id: 7, full_name: "Federico Gomez", profile_picture: null, is_host: true }],
  ...over,
});

test("short times: today, tomorrow, a weekday", () => {
  assert.equal(shortWhen("Tue, Dec 1 · 2:00 PM", NOW), "Today 2 PM");
  assert.equal(shortWhen("Wed, Dec 2 · 9:30 AM", NOW), "Tomorrow 9:30 AM");
  assert.equal(shortWhen("Sat, Dec 5 · 3:00 PM", NOW), "Sat 3 PM");
  assert.equal(shortWhen("soon", NOW), "soon");
  assert.equal(shortWhen(null, NOW), null);
});

test("a host looking to hit, with Join", () => {
  const [row] = circleActivityRows({ matches: [match()] }, { now: NOW });
  assert.equal(row.title, "Federico is looking to hit");
  assert.equal(row.detail, "Today 2 PM · Marina Racquet Club · singles");
  assert.equal(row.cta, "Join");
  assert.equal(row.initials, "FG");
  assert.equal(row.href, "/matches/40");
});

test("a host's Dingles they're already in: no Join; someone playing in another's match", () => {
  const rows = circleActivityRows(
    {
      matches: [
        match({
          match_id: 525,
          when_label: "Sat, Dec 5 · 3:00 PM",
          location: "Penmar Rec Center, 1341 Lake St, Venice, CA 90291, USA",
          format: "dingles",
          spots_open: 6,
          host: { id: 8, full_name: "Samuel Fox" },
          people: [{ id: 8, full_name: "Samuel Fox", profile_picture: "https://x/s.jpg", is_host: true }],
        }),
        match({
          match_id: 41,
          format: "doubles",
          host: { id: 9, full_name: "Dana White" },
          people: [{ id: 11, full_name: "Artur Chen", profile_picture: null, is_host: false }],
        }),
      ],
    },
    { bookedKeys: new Set(["match:525"]), now: NOW },
  );
  assert.equal(rows[0].title, "Samuel is hosting Dingles");
  assert.equal(rows[0].detail, "Sat 3 PM · Penmar Rec Center · you're in");
  assert.equal(rows[0].cta, null);
  assert.equal(rows[0].avatarUrl, "https://x/s.jpg");
  assert.equal(rows[1].title, "Artur is playing doubles");
  assert.match(rows[1].detail ?? "", /hosted by Dana$/);
  assert.equal(rows[1].cta, "Join", "Join says there's room, so the count isn't repeated");
});

test("at most three rows; the players line", () => {
  const rows = circleActivityRows({ matches: [1, 2, 3, 4].map((id) => match({ match_id: id })) }, { now: NOW });
  assert.equal(rows.length, 3);
  assert.equal(playersNearLine(76), "76 players to hit with near you");
  assert.equal(playersNearLine(1), "1 player to hit with near you");
  assert.equal(playersNearLine(0), null);
});

test("circle wins: who beat whom, score with dashes, when, and their level after (NTRP, never raw TPR)", () => {
  const rows = circleWinRows(
    [
      { result_id: 1, played_at: "2026-11-30", winner: { id: 20, full_name: "Artur Chen", picture: null }, loser: { id: 21, full_name: "Ben Ito" }, score: "6-4, 7-5", retired: false, rating_after: 6.5, ntrp_after: 4.25 },
      { result_id: 2, played_at: "2026-11-28", winner: { id: 22, full_name: "Cara Diaz", picture: "https://x/c.jpg" }, loser: { id: 23, full_name: "Dee Fox" }, score: "6-1", retired: true, rating_after: null },
    ],
    NOW,
  );
  assert.deepEqual(rows.map((row) => [row.title, row.detail, row.href, row.cta]), [
    ["Artur beat Ben 6–4, 7–5", "Yesterday · now NTRP 4.25", "/players/20", null],
    ["Cara beat Dee 6–1 (retired)", "Sat", "/players/22", null],
  ]);
  assert.equal(rows[0].initials, "AC");
});

test("open matches come before results, three rows in all", () => {
  const matches = circleActivityRows({ matches: [match({ match_id: 1 }), match({ match_id: 2 })] }, { now: NOW });
  const wins = circleWinRows(
    [1, 2].map((id) => ({ result_id: id, played_at: "2026-11-30", winner: { id, full_name: "Artur Chen", picture: null }, loser: { id: 9, full_name: "Ben" }, score: "6-4", retired: false, rating_after: 4 })),
    NOW,
  );
  assert.deepEqual(circleRows(matches, wins).map((row) => row.key), ["match-1", "match-2", "result-1"]);
  const three = circleActivityRows({ matches: [1, 2, 3].map((id) => match({ match_id: id })) }, { now: NOW });
  assert.deepEqual(circleRows(three, wins).map((row) => row.key), ["match-1", "match-2", "result-1"], "a result isn't crowded out");
  assert.deepEqual(circleRows(three, []).map((row) => row.key), ["match-1", "match-2", "match-3"]);
});

test("a raw TPR is never shown: no NTRP equivalent, no rating", () => {
  const [row] = circleWinRows(
    [{ result_id: 3, played_at: "2026-11-30", winner: { id: 20, full_name: "Artur Chen", picture: null }, loser: { id: 21, full_name: "Ben Ito" }, score: "6-4", retired: false, rating_after: 6.5, ntrp_after: null }],
    NOW,
  );
  assert.equal(row.detail, "Yesterday");
});
