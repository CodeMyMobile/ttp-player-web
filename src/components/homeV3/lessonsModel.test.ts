import assert from "node:assert/strict";
import test from "node:test";

import type { LevelMatchedLesson } from "../../features/leagueDashboard/levelMatchedLessons";
import { homeCoachRows, homeLessonRows, splitLessonTitle, tennisPlanCoachIds } from "./lessonsModel";

const lesson = (over: Partial<LevelMatchedLesson>): LevelMatchedLesson => ({
  id: "1",
  title: "Liveball 4.5",
  levelPill: "4.5",
  band: { min: 4.5, max: 4.5 },
  external: false,
  spotsLabel: "3 spots left",
  path: "/group-lessons/1",
  when: "",
  whenShort: "",
  venue: "Stoner Park",
  coachName: "Manny Fortune",
  coachId: 50,
  price: null,
  startsAt: new Date(2026, 11, 1, 20, 0),
  ...over,
});

const NOW = new Date(2026, 11, 1, 9, 0); // Tue, Dec 1

test("lesson rows: day and time, level, coach, price, and why it's here", () => {
  const rows = homeLessonRows(
    [
      lesson({}),
      lesson({ id: "2", title: "Chaparal Friday liveball", levelPill: "4.0–5.0", band: { min: 4, max: 5 }, coachName: "Coach Paul", coachId: 7, price: "$40", startsAt: new Date(2026, 11, 4, 9, 0), path: "/group-lessons/2" }),
      lesson({ id: "3", title: "Culver Liveball", levelPill: "4.25", band: { min: 4.25, max: 4.25 }, coachName: "Paul and Sal", coachId: 7, price: "$42.50", startsAt: new Date(2026, 11, 8, 18, 30) }),
      lesson({ id: "4" }),
    ],
    4.5,
    tennisPlanCoachIds("7"),
    NOW,
  );
  assert.equal(rows.length, 3, "three at most");
  // The level isn't repeated: "4.5" is in the title; "Your level · 4.5" already says it.
  assert.deepEqual([rows[0].day, rows[0].time, rows[0].detail, rows[0].tags], ["Today", "8:00 PM", "Manny Fortune", ["Your level · 4.5"]]);
  assert.deepEqual([rows[1].day, rows[1].time, rows[1].detail, rows[1].tags], ["Fri 4", "9:00 AM", "Coach Paul · $40", ["Your level · 4.5", "Tennis Plan class"]]);
  // "Near your level" doesn't say the class's level, so the subline does.
  assert.deepEqual([rows[2].day, rows[2].detail, rows[2].tags], ["Tue 8", "4.25 · Paul and Sal · $42.50", ["Near your level", "Tennis Plan class"]]);
});

test("our own coach ids from the setting", () => {
  assert.deepEqual([...tennisPlanCoachIds("12, 40,x,0")], [12, 40]);
  assert.equal(tennisPlanCoachIds(undefined).size, 0);
});

test("coach rows: their own coaches first, then suggestions not already theirs", () => {
  const rows = homeCoachRows(
    [{ id: 7, coach_name: "Paul Cochrane", profile_picture: "https://x/p.jpg" }],
    [
      { id: 7, full_name: "Paul Cochrane", reasons: ["Matches your level"] },
      { id: 9, full_name: "Sal Ortiz", reasons: ["Matches your level", "Fits your budget"], pricing: { private: 90 } },
      { id: 11, full_name: "Manny Fortune", reasons: [] },
      { id: 12, full_name: "Extra Coach", reasons: [] },
    ],
  );
  assert.deepEqual(
    rows.map((row) => [row.name, row.tag, row.price, row.href]),
    [
      ["Paul Cochrane", "Your coach", null, "/coaches/7"],
      ["Sal Ortiz", "Matches your level", "$90/hr", "/coaches/9"],
      ["Manny Fortune", null, null, "/coaches/11"],
    ],
  );
  assert.equal(rows[0].photoUrl, "https://x/p.jpg");
  assert.equal(rows[1].initials, "SO");
});

test("bracketed details move from the title to the subline", () => {
  assert.deepEqual(splitLessonTitle("Liveball Intensive (2h, curated 3.5-4.0 group)"), { title: "Liveball Intensive", extra: "2h, curated 3.5-4.0 group" });
  assert.deepEqual(splitLessonTitle("Liveball 4.5"), { title: "Liveball 4.5", extra: null });
  assert.deepEqual(splitLessonTitle("(Members only) Drills"), { title: "Drills", extra: "Members only" });
  const [row] = homeLessonRows(
    [lesson({ title: "Liveball Intensive (2h, curated 4.5-5.0 group)", levelPill: "4.5–5.0", band: { min: 4.5, max: 5 }, coachName: "Coach Paul", price: "$55" })],
    4.5,
    new Set(),
    NOW,
  );
  assert.equal(row.title, "Liveball Intensive");
  assert.equal(row.detail, "2h, curated 4.5-5.0 group · Coach Paul · $55");
});
