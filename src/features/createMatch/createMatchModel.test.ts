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

import {
  dayStrip,
  defaultPlayers,
  defaultTime,
  hasDuplicateTimes,
  isAhead,
  playersLabel,
  timeChipLabel,
  timeRange,
  timeSlots,
  whenLine,
} from "./createMatchModel";

test("players: fixed for singles and doubles; dingles and round robin from the last one of that format, else 8, kept to 3–16", () => {
  assert.equal(defaultPlayers("singles", { singles: 6 }), 2);
  assert.equal(defaultPlayers("doubles"), 4);
  assert.equal(defaultPlayers("dingles"), 8);
  assert.equal(defaultPlayers("dingles", { dingles: 10 }), 10);
  assert.equal(defaultPlayers("round_robin", { round_robin: 40 }), 16);
  assert.equal(defaultPlayers("round_robin", { round_robin: 2 }), 3);
  assert.equal(playersLabel(8), "8 players (you + 7)");
});

test("when: the day strip, the 30-minute slots, and where the time starts", () => {
  const now = new Date(2026, 11, 1, 9, 20); // Tue Dec 1, 9:20 AM
  const strip = dayStrip(now);
  assert.equal(strip.length, 7);
  assert.deepEqual(strip[0], { date: "2026-12-01", label: "Today", day: 1 });
  assert.equal(strip[4].label, "Sat");
  const slots = timeSlots();
  assert.equal(slots[0], "06:00");
  assert.equal(slots.at(-1), "22:00");
  assert.equal(slots.length, 33);
  assert.deepEqual(defaultTime(null, now), { date: "2026-12-01", time: "10:00" });
  assert.deepEqual(defaultTime("18:00", now), { date: "2026-12-01", time: "18:00" });
  assert.deepEqual(defaultTime("08:00", now), { date: "2026-12-02", time: "08:00" });
  assert.deepEqual(defaultTime(null, new Date(2026, 11, 1, 22, 30)), { date: "2026-12-02", time: "18:00" });
  assert.equal(isAhead({ date: "2026-12-01", time: "09:00" }, now), false);
  assert.equal(isAhead({ date: "2026-12-01", time: "09:30" }, now), true);
});

test("when: labels, ranges and duplicate options", () => {
  assert.equal(timeChipLabel({ date: "2026-12-05", time: "15:00" }), "Sat 5 · 3:00 PM");
  assert.equal(timeChipLabel({ date: "2026-12-06", time: "10:30" }), "Sun 6 · 10:30 AM");
  assert.equal(timeRange("15:00", 120), "3:00–5:00 PM");
  assert.equal(timeRange("11:00", 120), "11:00 AM–1:00 PM");
  assert.equal(whenLine({ date: "2026-12-05", time: "15:00" }, 120), "Sat, Dec 5 · 3:00–5:00 PM");
  assert.equal(hasDuplicateTimes([{ date: "2026-12-05", time: "15:00" }, { date: "2026-12-05", time: "15:00" }]), true);
  assert.equal(hasDuplicateTimes([{ date: "2026-12-05", time: "15:00" }, { date: "2026-12-06", time: "15:00" }]), false);
});

import { courtTitle, milesLabel, nearbyDetail, samePlace, togglePlace, yourCourtDetail } from "./createMatchModel";

test("where: court names, details and picking up to 3 places", () => {
  assert.equal(courtTitle("Penmar Recreation Center, 1341 Lake St, Venice, CA 90291, USA"), "Penmar Recreation Center");
  assert.equal(milesLabel(0.42), "0.4 mi");
  assert.equal(milesLabel(12.6), "13 mi");
  assert.equal(milesLabel(null), null);
  assert.equal(yourCourtDetail({ matches_played: 12, distance_miles: 0.4 }), "Played here 12 times · 0.4 mi");
  assert.equal(yourCourtDetail({ matches_played: 1, distance_miles: null }), "Played here once");
  assert.equal(nearbyDetail({ area: "West LA", distance_miles: 2.1 }), "West LA · 2.1 mi");
  const penmar = { location_text: "Penmar Recreation Center, 1341 Lake St", latitude: 33.9969, longitude: -118.4559 };
  const penmarShort = { location_text: "Penmar Recreation Center", latitude: null, longitude: null };
  const stoner = { location_text: "Stoner Recreation Center", latitude: 34.036, longitude: -118.452 };
  assert.equal(samePlace(penmar, penmarShort), true);
  assert.equal(samePlace(penmar, stoner), false);
  assert.deepEqual(togglePlace([penmar], penmarShort), []);
  assert.equal(togglePlace([penmar], stoner).length, 2);
  const four = { location_text: "Westwood", latitude: 34.06, longitude: -118.44 };
  const three = togglePlace(togglePlace([penmar], stoner), { location_text: "Mar Vista", latitude: 34.0, longitude: -118.43 });
  assert.equal(togglePlace(three, four).length, 3);
});
