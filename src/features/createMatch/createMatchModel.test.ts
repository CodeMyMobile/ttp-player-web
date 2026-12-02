import assert from "node:assert/strict";
import test from "node:test";

import {
  blankDraft,
  draftFromPlayAgain,
  draftTouched,
  formatKeyOf,
  nextOccurrence,
  playAgainLabels,
  shortClock,
  shortLength,
  stepsFor,
  type PlayAgainMatch,
} from "./createMatchModel";

const recent = (over: Partial<PlayAgainMatch> = {}): PlayAgainMatch => ({
  id: 525,
  match_format: "Dingles",
  start_date_time: "2026-11-28T23:00:00.000Z", // Sat 3:00 PM in Los Angeles
  timezone: "America/Los_Angeles",
  duration_minutes: 120,
  location_text: "Penmar Recreation Center, 1341 Lake St, Venice, CA 90291, USA",
  latitude: 33.9969,
  longitude: -118.4559,
  match_type: "open",
  skill_level_min: 4.5,
  skill_level_max: 4.5,
  player_limit: 8,
  balls: "Host provides",
  notes: "Courts 3 and 4",
  ...over,
});

test("formats from what the API stores", () => {
  assert.equal(formatKeyOf("Round Robin"), "round_robin");
  assert.equal(formatKeyOf("mixed_doubles"), "doubles");
  assert.equal(formatKeyOf("dingles"), "dingles");
  assert.equal(formatKeyOf("practice"), null);
});

test("the next occurrence of a weekday: today if it's still ahead, else the coming one", () => {
  const tuesdayMorning = new Date(2026, 11, 1, 9, 0); // Tue Dec 1
  assert.equal(nextOccurrence(6, "15:00", tuesdayMorning), "2026-12-05"); // Sat
  assert.equal(nextOccurrence(2, "18:00", tuesdayMorning), "2026-12-01"); // today, later on
  assert.equal(nextOccurrence(2, "08:00", tuesdayMorning), "2026-12-08"); // today's has passed
});

test("play again copies the match to the next same weekday and time, with its place, level and extras", () => {
  const draft = draftFromPlayAgain(recent(), new Date(2026, 11, 1, 9, 0));
  assert.equal(draft.format, "dingles");
  assert.equal(draft.playerLimit, 8);
  assert.deepEqual(draft.times, [{ date: "2026-12-05", time: "15:00" }]);
  assert.equal(draft.durationMinutes, 120);
  assert.equal(draft.places[0].location_text.startsWith("Penmar"), true);
  assert.deepEqual(draft.level, { mode: "custom", min: 4.5, max: 4.5 });
  // Before the fix, "Host provides" was automatic: not copied.
  assert.equal(draft.balls, false);
  assert.equal(draftFromPlayAgain(recent({ start_date_time: "2026-12-12T23:00:00.000Z" }), new Date(2026, 11, 1, 9, 0)).balls, true);
  assert.equal(draft.notes, "Courts 3 and 4");
  assert.deepEqual(draftFromPlayAgain(recent({ skill_level_min: null, skill_level_max: null, match_type: "private" })).level, { mode: "any" });
});

test("the play again card's words", () => {
  assert.deepEqual(playAgainLabels(recent()), { title: "Dingles · Sat 3 PM", detail: "Penmar · 2h · open · 4.5" });
  assert.equal(playAgainLabels(recent({ skill_level_min: 4, skill_level_max: 4.75, match_type: "private", duration_minutes: 90 })).detail, "Penmar · 1.5h · private · 4.0–4.75");
  assert.equal(shortClock("09:30"), "9:30 AM");
  assert.equal(shortLength(180), "3h");
});

test("steps: private adds the invite step; a blank draft isn't worth asking about", () => {
  assert.deepEqual(stepsFor(blankDraft()), ["what", "when", "where", "who", "review"]);
  assert.deepEqual(stepsFor({ ...blankDraft(), type: "private" }), ["what", "when", "where", "who", "invite", "review"]);
  assert.equal(draftTouched(blankDraft()), false);
  assert.equal(draftTouched({ ...blankDraft(), format: "singles" }), true);
});
