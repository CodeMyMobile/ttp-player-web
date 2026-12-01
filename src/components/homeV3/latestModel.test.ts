import assert from "node:assert/strict";
import test from "node:test";

import type { LeagueLatestResult } from "../../api/leagues";
import { latestLines } from "./latestModel";

const NOW = new Date("2026-12-01T18:00:00Z");
const result = (over: Partial<LeagueLatestResult>): LeagueLatestResult => ({
  fixture_id: 1,
  winner_id: 600,
  winner_name: "Carmen Ruiz",
  loser_id: 601,
  loser_name: "Danny Lee",
  score: "6-3, 6-4",
  confirmed_at: "2026-11-30T10:00:00Z",
  rank_before: 4,
  rank_after: 2,
  ...over,
});

test("requests first, then results newest first, three at most", () => {
  const lines = latestLines(
    [
      {
        leagueId: "12",
        requests: [{ fixture_id: 7, match_id: 70, from_id: 3, from_name: "Adam Fox", proposed_times: ["2026-12-05T15:00:00Z", "2026-12-06T10:00:00Z"], timezone: null }],
        results: [
          result({}),
          result({ fixture_id: 2, winner_name: "Bea Cho", loser_name: "Ed Park", confirmed_at: "2026-11-25T10:00:00Z", rank_before: 3, rank_after: 3 }),
          result({ fixture_id: 3, confirmed_at: "2026-11-20T10:00:00Z" }),
        ],
      },
    ],
    500,
    NOW,
  );
  assert.deepEqual(
    lines.map((line) => `${line.lead} ${line.rest}`),
    ["Adam wants to play you this week", "Carmen beat Danny 6–3, 6–4 · moves to 2nd", "Bea beat Ed 6–3, 6–4"],
  );
  assert.equal(lines[0].href, "/leagues/12/dashboard");
  assert.equal(lines[1].href, "/leagues/12/dashboard?section=standings");
});

test("the viewer's own results say you; a far-off proposal gives its date", () => {
  const lines = latestLines(
    [
      {
        leagueId: "12",
        requests: [{ fixture_id: 8, match_id: 80, from_id: 4, from_name: "Sam Rivera", proposed_times: ["2026-12-20T15:00:00Z"], timezone: null }],
        results: [
          result({ winner_id: 500, winner_name: "Paul Cochrane", rank_before: 3, rank_after: 1 }),
          result({ fixture_id: 2, loser_id: 500, loser_name: "Paul Cochrane", confirmed_at: "2026-11-29T10:00:00Z", rank_before: 2, rank_after: 2 }),
        ],
      },
    ],
    500,
    NOW,
  );
  assert.deepEqual(
    lines.map((line) => `${line.lead} ${line.rest}`),
    ["Sam wants to play you on Dec 20", "You beat Danny 6–3, 6–4 · you move to 1st", "Carmen beat you 6–3, 6–4"],
  );
});
