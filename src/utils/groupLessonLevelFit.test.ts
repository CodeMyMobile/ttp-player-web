import assert from "node:assert/strict";
import test from "node:test";

import { classLevelBand, fitsPlayerLevel, formatPlayerLevel, playerLevelOf } from "./groupLessonLevelFit.ts";

// Titles and labels as they are in production today.
const LIVE = {
  sal35: { title: "Culver City High 3.5+ Liveball with coach Sal", level: 3.5, skillLabel: "Intermediate (NTRP 3.5)" },
  liveball40: { title: "4.0 Liveball at Culver City High", level: 4, skillLabel: "Advanced (NTRP 4.0)" },
  liveball45: { title: "4.5+ Liveball at Culver City HS", level: 4.5, skillLabel: "Advanced Plus (NTRP 4.5)" },
  advBeginner: { title: "Culver Adv. Beginner Clinic with Coach Sal", level: 3, skillLabel: "Advanced Beginner (NTRP 3.0)" },
  intensive: { title: "Liveball Intensive (2h, curated 3.5-4.0 group)", level: null, skillLabel: "All levels" },
  chaparal: { title: "Chaparal Friday liveball", level: null, skillLabel: "All levels" },
};

test("reads the level from the title first, then the class's level", () => {
  assert.deepEqual(classLevelBand(LIVE.sal35), { min: 3.5, max: null });
  assert.deepEqual(classLevelBand(LIVE.liveball40), { min: 4, max: 4 });
  assert.deepEqual(classLevelBand(LIVE.liveball45), { min: 4.5, max: null });
  assert.deepEqual(classLevelBand(LIVE.advBeginner), { min: 3, max: 3 });
  assert.deepEqual(classLevelBand(LIVE.intensive), { min: 3.5, max: 4 });
  assert.equal(classLevelBand(LIVE.chaparal), null);
});

test("doesn't mistake times and durations for levels", () => {
  assert.equal(classLevelBand({ title: "Sunday 6.5 hour camp" }), null);
  assert.equal(classLevelBand({ title: "Drills at 7.0pm" }), null);
  assert.equal(classLevelBand({ title: "Cardio tennis 2h" }), null);
  assert.deepEqual(classLevelBand({ title: "Doubles 3.0 to 3.5" }), { min: 3, max: 3.5 });
  assert.equal(classLevelBand({ title: "Evening drills 6.30-7.30pm" }), null);
});

test("reads the external listings' ranges, including quarter levels", () => {
  assert.deepEqual(classLevelBand({ title: "Skills & Drills: 2.5 - 3.0" }), { min: 2.5, max: 3 });
  assert.deepEqual(classLevelBand({ title: "2.75 - 3.25 Live Ball" }), { min: 2.75, max: 3.25 });
  assert.deepEqual(classLevelBand({ title: "3.5-4.0 Ladies Liveball" }), { min: 3.5, max: 4 });
  assert.equal(fitsPlayerLevel(classLevelBand({ title: "2.75 - 3.25 Live Ball" }), 3), true);
  assert.equal(fitsPlayerLevel(classLevelBand({ title: "2.75 - 3.25 Live Ball" }), 3.5), true);
  // A class with a top must reach within a quarter: one topping out at 3.0 is for up to 3.25.
  assert.equal(fitsPlayerLevel(classLevelBand({ title: "Skills & Drills: 2.5 - 3.0" }), 3.5), false);
  assert.equal(fitsPlayerLevel(classLevelBand({ title: "Skills & Drills: 2.75 - 3.25" }), 3.5), true);
  assert.equal(fitsPlayerLevel(classLevelBand({ title: "Skills & Drills: 2.5 - 3.0" }), 4), false);
  assert.equal(fitsPlayerLevel(classLevelBand({ title: "2.75 - 3.25 Live Ball" }), 4.5), false);
});

const fitsFor = (level) =>
  Object.entries(LIVE)
    .filter(([, lesson]) => fitsPlayerLevel(classLevelBand(lesson), level))
    .map(([name]) => name);

test("a 3.5 player sees the 3.5 classes, not the 3.0 class or the 4.0 and 4.5+ liveballs", () => {
  assert.deepEqual(fitsFor(3.5), ["sal35", "intensive", "chaparal"]);
});

test("a 4.5 player sees the 4.5+ liveball, not the 4.0, the 3.5-4.0 intensive or the 3.5+", () => {
  // Paul: a class's top must be at least the player's level less 0.25.
  assert.deepEqual(fitsFor(4.5), ["liveball45", "chaparal"]);
});

test("a 4.0 player may join a 3.5+ class; a 3.5+ isn't half a level below a 4.5", () => {
  assert.equal(fitsPlayerLevel({ min: 3.5, max: null }, 4), true);
  assert.equal(fitsPlayerLevel({ min: 3.5, max: null }, 4.5), false);
});

test("a played rating is matched at the level the player is shown", () => {
  // 4.6 and 4.74 both show as 4.5, so they get a 4.5's classes, the 4.0 ones included.
  assert.deepEqual(fitsFor(4.6), fitsFor(4.5));
  assert.deepEqual(fitsFor(4.74), fitsFor(4.5));
});

test("a class with no level is open to everyone", () => {
  assert.equal(fitsPlayerLevel(null, 2.5), true);
  assert.equal(fitsPlayerLevel(null, 5.5), true);
});

test("player level: played rating, then USTA, then quiz; zero is no level", () => {
  assert.equal(playerLevelOf({ calculated_ntrp: 3.75, matches_played: 4, usta_rating: 3.5 }), 3.75);
  assert.equal(playerLevelOf({ calculated_ntrp: 3.75, matches_played: 0, usta_rating: 3.5 }), 3.5);
  assert.equal(playerLevelOf({ usta_rating: "4.0", self_rated_seed: 3.5 }), 4);
  assert.equal(playerLevelOf({ usta_rating: null, self_rated_seed: 3.5 }), 3.5);
  assert.equal(playerLevelOf({ usta_rating: 0, self_rated_seed: 0, calculated_ntrp: null }), null);
  assert.equal(playerLevelOf(null), null);
});

test("chip shows the nearest half level", () => {
  assert.equal(formatPlayerLevel(3.67), "3.5");
  assert.equal(formatPlayerLevel(3.8), "4.0");
  assert.equal(formatPlayerLevel(4), "4.0");
});

test("a range written as the class's level keeps both ends", () => {
  assert.deepEqual(classLevelBand({ title: "Chaparal Friday liveball", level: 4, skillLabel: "4.0-5.0" }), { min: 4, max: 5 });
  assert.deepEqual(classLevelBand({ title: "Chaparal Friday liveball", level: 4, skillLabel: "4.0+" }), { min: 4, max: null }, "an open band, as in a title");
  assert.deepEqual(classLevelBand({ title: "Clinic", level: 4, skillLabel: "Advanced (NTRP 4.0)" }), { min: 4, max: 4 }, "a single level as before");
});
