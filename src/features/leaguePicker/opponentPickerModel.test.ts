import assert from "node:assert/strict";
import test from "node:test";

import { choiceInstant } from "../createMatch/createMatchModel";
import { invitedLine, lookingRows, matchNeedBody, pickButtonLabel, pickerRows, recordLine, toggleId } from "./opponentPickerModel";

const player = (playerId: string, name: string, wins = 0, losses = 0) => ({ playerId, name, initials: name.slice(0, 2).toUpperCase(), wins, losses });
const bet = (id: number, shared: number, days: string[]) => ({ player_id: id, name: null, has_availability: true, shared_count: shared, shared_days: days, windows: [] });

test("best bets first, then everyone else still to play", () => {
  const still = [player("1", "Danny Eide", 2, 1), player("2", "Liam Ortiz"), player("3", "Kai Ward", 0, 2)];
  const { best, rest } = pickerRows(
    still,
    // 9 isn't still to play (already played); 1 shares no times.
    [bet(3, 3, ["Sat", "Sun", "Tue"]), bet(9, 5, ["Mon"]), bet(1, 0, [])],
  );
  assert.deepEqual(best.map((row) => [row.name, row.line]), [["Kai Ward", "3 shared times · Sat, Sun, Tue"]]);
  assert.deepEqual(rest.map((row) => [row.name, row.line]), [
    ["Danny Eide", "2–1 this season"],
    ["Liam Ortiz", "No results yet"],
  ]);
  // Without best bets (no times on file, or still loading) it's everyone in one list.
  assert.equal(pickerRows(still, null).rest.length, 3);
  assert.equal(recordLine({ wins: 0, losses: 0 }), "No results yet");
});

test("ticking players, and the button that moves on", () => {
  assert.deepEqual(toggleId(["1"], "2"), ["1", "2"]);
  assert.deepEqual(toggleId(["1", "2"], "1"), ["2"]);
  assert.equal(pickButtonLabel(0), "Pick who to invite");
  assert.equal(pickButtonLabel(1), "Next · 1 player");
  assert.equal(pickButtonLabel(4), "Next · 4 players");
});

test("the match need is the wall-clock time in the player's zone, at the court", () => {
  assert.deepEqual(
    matchNeedBody([{ date: "2026-12-05", time: "18:00" }], [{ location_text: "Penmar Park, Venice", latitude: 34, longitude: -118.4 }], "America/Los_Angeles"),
    {
      date: "2026-12-05",
      time: "18:00",
      location: "Penmar Park, Venice",
      latitude: 34,
      longitude: -118.4,
      visibility: "league",
      timezone: "America/Los_Angeles",
    },
  );
});

test("more times and courts go as options for the opponent to pick from", () => {
  const times = [{ date: "2026-12-05", time: "18:00" }, { date: "2026-12-06", time: "09:30" }];
  const places = [{ location_text: "Penmar Park, Venice", latitude: 34, longitude: -118.4 }, { location_text: "Cheviot Hills", latitude: null, longitude: null }];
  const body = matchNeedBody(times, places, "America/Los_Angeles");
  assert.equal(body.date, "2026-12-05");
  assert.equal(body.location, "Penmar Park, Venice");
  assert.deepEqual(body.time_options, [choiceInstant(times[1]).toISOString()]);
  assert.deepEqual(body.location_options, [places[1]]);
  // One of each: no options sent.
  const plain = matchNeedBody(times.slice(0, 1), places.slice(0, 1));
  assert.equal("time_options" in plain || "location_options" in plain, false);
  assert.throws(() => matchNeedBody([], places));
});

test("who the invites went to", () => {
  assert.equal(invitedLine(["Danny Eide"]), "Invite sent to Danny");
  assert.equal(invitedLine(["Danny Eide", "Kai Ward"]), "Invites sent to Danny and Kai");
  assert.equal(invitedLine(["Danny Eide", "Kai Ward", "Liam Ortiz"]), "Invites sent to Danny, Kai and Liam");
  assert.equal(invitedLine(["Danny Eide", "Kai Ward", "Liam Ortiz", "Sam Lee"]), "Invites sent to Danny, Kai and 2 others");
});

test("also looking around then: open, one per player, not you or who you invited", () => {
  const suggestion = (id: number, playerId: number, extra: Record<string, unknown> = {}) => ({
    id,
    suggested_player_id: playerId,
    player_name: `Player ${playerId}`,
    match_date: "2026-12-05",
    match_time: "17:00",
    match_location: "Mar Vista Rec, Los Angeles",
    status: "open",
    is_available: true,
    ...extra,
  });
  const rows = lookingRows(
    [
      suggestion(1, 7),
      suggestion(2, 7, { match_time: "19:00" }), // same player twice: the closer one only
      suggestion(3, 8, { status: "confirmed", is_available: false }), // taken
      suggestion(4, 2), // just invited
      suggestion(5, 99), // you
      suggestion(6, 9, { match_location: null }),
    ],
    "99",
    ["2"],
  );
  assert.deepEqual(
    rows.map((row) => [row.suggestionId, row.name, row.line]),
    [
      ["1", "Player 7", "Sat 5 · 5:00 PM · Mar Vista Rec"],
      ["6", "Player 9", "Sat 5 · 5:00 PM"],
    ],
  );
});
