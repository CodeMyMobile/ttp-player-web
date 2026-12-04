import assert from "node:assert/strict";
import test from "node:test";

import type { LessonClass } from "../../api/lessonClasses";
import {
  EMPTY_FILTERS,
  applyFilters,
  byCoach,
  cheapestPackPerClass,
  classFitsRange,
  coachChips,
  coachLine,
  dayStrip,
  dollars,
  externalHref,
  filtersToSearch,
  groupClasses,
  levelPromptSnoozed,
  levelRange,
  nextDayFor,
  onDay,
  parseFilters,
  pointsWorth,
  spotsLabel,
  timeRange,
  venueLine,
} from "./lessonsListModel";

const lesson = (id: number, extra: Partial<LessonClass> = {}): LessonClass => ({
  id,
  title: "Cardio tennis",
  format: "open",
  date: "2026-12-05",
  starts_at: "2026-12-05T08:00:00",
  ends_at: "2026-12-05T09:00:00",
  duration_minutes: 60,
  level: null,
  coach: { id: 10, slug: "artur", name: "Artur C.", first_name: "Artur", photo_url: null, certifications: ["PTR"] },
  venue: { location_id: 1, name: "Mar Vista Rec", address: null, lat: 34, lng: -118, distance_miles: 0.9 },
  spots: { limit: 8, left: 6, full: false, waitlist_count: 0 },
  price_cents: 3000,
  pack_from_per_class_cents: 2600,
  weather: null,
  booked_by_me: false,
  ...extra,
});

const band = (min: number, max: number, label = `${min}–${max}`) => ({ min, max, label });

test("level: a 4.5 sees classes reaching into 4.0–5.0", () => {
  const range = levelRange(4.5);
  assert.deepEqual(range, { min: 4, max: 5, label: "4.0–5.0" });
  assert.equal(classFitsRange(band(3.5, 4.5), range), true);
  assert.equal(classFitsRange(band(4.0, 7.0, "4.0+"), range), true);
  assert.equal(classFitsRange(band(4.5, 5.0), range), true);
  assert.equal(classFitsRange(band(2.5, 3.0), range), false);
  // A single value is min = max.
  assert.equal(classFitsRange(band(5.0, 5.0, "5.0"), range), true);
  assert.equal(classFitsRange(band(5.5, 5.5, "5.5"), range), false);
  // All levels, or a player with no level: always.
  assert.equal(classFitsRange(null, range), true);
  assert.equal(classFitsRange(band(2.5, 3.0), levelRange(null)), true);
  assert.equal(levelRange(0), null);
});

test("level: 4.0+ as the API sends it (no top) reaches 7.0", () => {
  const plus = { min: 4, max: null, label: "4.0+" };
  assert.equal(classFitsRange(plus, levelRange(4.5)), true);
  assert.equal(classFitsRange(plus, levelRange(5.5)), true);
  assert.equal(classFitsRange(plus, levelRange(3.0)), false);
});

test("filters: level never hides a class you've booked; all levels shows everything", () => {
  const classes = [lesson(1, { level: band(2.5, 3.0) }), lesson(2, { level: band(2.5, 3.0), booked_by_me: true }), lesson(3)];
  const range = levelRange(4.5);
  assert.deepEqual(applyFilters(classes, EMPTY_FILTERS, range).map((c) => c.id), [2, 3]);
  assert.deepEqual(applyFilters(classes, { ...EMPTY_FILTERS, allLevels: true }, range).map((c) => c.id), [1, 2, 3]);
});

test("filters: nearby, price, format, park and search", () => {
  const classes = [
    lesson(1),
    lesson(2, { venue: { ...lesson(2).venue, name: "Penmar", distance_miles: 7 }, price_cents: 4500, format: "restricted", title: "Match play" }),
    lesson(3, { venue: { ...lesson(3).venue, distance_miles: null } }),
  ];
  const ids = (filters: Partial<typeof EMPTY_FILTERS>) => applyFilters(classes, { ...EMPTY_FILTERS, ...filters }, null).map((c) => c.id);
  assert.deepEqual(ids({ nearby: true }), [1]);
  assert.deepEqual(ids({ maxPrice: 40 }), [1, 3]);
  assert.deepEqual(ids({ format: "restricted" }), [2]);
  assert.deepEqual(ids({ park: "Penmar" }), [2]);
  assert.deepEqual(ids({ query: "match pen" }), [2]);
  assert.deepEqual(ids({ query: "artur" }), [1, 2, 3]);
});

test("filters round-trip through the URL", () => {
  const filters = { ...EMPTY_FILTERS, day: "2026-12-05", coach: "paul", allLevels: true, nearby: true, maxPrice: 40, format: "open" as const, park: "Penmar", query: "serve" };
  const search = filtersToSearch(filters);
  assert.equal(search, "day=2026-12-05&coach=paul&level=all&near=1&price=40&format=open&park=Penmar&q=serve");
  assert.deepEqual(parseFilters(search), filters);
  assert.deepEqual(parseFilters("day=tomorrow&format=x&price=-3"), EMPTY_FILTERS);
  assert.equal(filtersToSearch(EMPTY_FILTERS), "");
});

test("day strip: 14 days from today, Today first, each with its count", () => {
  const strip = dayStrip([lesson(1), lesson(2), lesson(3, { date: "2026-12-07" })], "2026-12-03");
  assert.equal(strip.length, 14);
  assert.deepEqual(strip.slice(0, 5), [
    { date: "2026-12-03", label: "Today", dayOfMonth: "3", count: 0 },
    { date: "2026-12-04", label: "Fri", dayOfMonth: "4", count: 0 },
    { date: "2026-12-05", label: "Sat", dayOfMonth: "5", count: 2 },
    { date: "2026-12-06", label: "Sun", dayOfMonth: "6", count: 0 },
    { date: "2026-12-07", label: "Mon", dayOfMonth: "7", count: 1 },
  ]);
  assert.equal(strip[13].date, "2026-12-16");
});

test("coach chips: most classes first, then by name; day and coach combine", () => {
  const paul = { id: 1, slug: "paul", name: "Paul Cochrane", first_name: "Paul", photo_url: null, certifications: [] };
  const classes = [lesson(1), lesson(2, { coach: paul }), lesson(3, { coach: paul, date: "2026-12-06" })];
  assert.deepEqual(coachChips(classes).map((chip) => [chip.key, chip.firstName, chip.count]), [["paul", "Paul", 2], ["artur", "Artur", 1]]);
  assert.deepEqual(byCoach(onDay(classes, "2026-12-05"), "paul").map((c) => c.id), [2]);
  assert.equal(nextDayFor(classes, "paul"), "2026-12-05");
  assert.equal(nextDayFor(classes, "nobody"), null);
});

test("groups: by day for the week; morning, afternoon, evening for one day", () => {
  const classes = [
    lesson(1, { starts_at: "2026-12-05T13:00:00" }),
    lesson(2),
    lesson(3, { date: "2026-12-06", starts_at: "2026-12-06T18:30:00" }),
    lesson(4, { starts_at: "2026-12-05T10:00:00" }),
  ];
  assert.deepEqual(groupClasses(classes, null).map((g) => [g.heading, g.classes.map((c) => c.id)]), [
    ["Sat Dec 5", [2, 4, 1]],
    ["Sun Dec 6", [3]],
  ]);
  assert.deepEqual(groupClasses(onDay(classes, "2026-12-05"), "2026-12-05").map((g) => [g.heading, g.classes.map((c) => c.id)]), [
    ["Sat Dec 5 · Morning", [2, 4]],
    ["Afternoon", [1]],
  ]);
});

test("card words", () => {
  assert.equal(timeRange("2026-12-05T08:00:00", "2026-12-05T09:00:00"), "8:00–9:00 AM");
  assert.equal(timeRange("2026-12-05T11:30:00", "2026-12-05T12:30:00"), "11:30 AM–12:30 PM");
  assert.equal(timeRange("2026-12-05T13:00:00", null), "1:00 PM");
  assert.equal(dollars(3000), "$30");
  assert.equal(dollars(3250), "$32.50");
  assert.equal(dollars(null), null);
  assert.equal(coachLine(lesson(1, { coach: { ...lesson(1).coach, name: "Paul Cochrane", certifications: ["USPTA", "PTR Elite", "USTA"] } })), "with Paul Cochrane · USPTA · PTR Elite");
  assert.equal(venueLine(lesson(1)), "Mar Vista Rec · 0.9 mi");
  assert.equal(venueLine(lesson(1, { venue: { ...lesson(1).venue, distance_miles: null } })), "Mar Vista Rec");
  assert.deepEqual(spotsLabel(lesson(1)), { text: "6 spots left", tone: "ok" });
  assert.deepEqual(spotsLabel(lesson(1, { spots: { limit: 8, left: 2, full: false, waitlist_count: 0 } })), { text: "2 spots left", tone: "low" });
  assert.deepEqual(spotsLabel(lesson(1, { spots: { limit: 8, left: 1, full: false, waitlist_count: 0 } })), { text: "1 spot left", tone: "low" });
  assert.deepEqual(spotsLabel(lesson(1, { spots: { limit: 8, left: 0, full: true, waitlist_count: 3 } })), { text: "Waitlist", tone: "low" });
  assert.equal(spotsLabel(lesson(1, { spots: { limit: null, left: null, full: false, waitlist_count: 0 } })), null);
  assert.equal(cheapestPackPerClass([lesson(1), lesson(2, { pack_from_per_class_cents: 3700 }), lesson(3, { pack_from_per_class_cents: null })]), 2600);
});

test("the level prompt stays away for 30 days after it's dismissed", () => {
  const now = Date.UTC(2026, 11, 4);
  assert.equal(levelPromptSnoozed(null, now), false);
  assert.equal(levelPromptSnoozed(String(now - 29 * 86400000), now), true);
  assert.equal(levelPromptSnoozed(String(now - 31 * 86400000), now), false);
});

test("provider links: http(s) as given, https added when missing, other schemes refused", () => {
  assert.equal(externalHref("https://provider.example/book"), "https://provider.example/book");
  assert.equal(externalHref("provider.example/book"), "https://provider.example/book");
  assert.equal(externalHref("javascript:alert(1)"), null);
  assert.equal(externalHref(""), null);
});

test("Garage points read points first, worth second", () => {
  assert.equal(pointsWorth(200, 1000, "The Tennis Garage"), "200 points at The Tennis Garage (worth $10)");
  assert.equal(pointsWorth(20, 100, "The Tennis Garage"), "20 points at The Tennis Garage (worth $1)");
});
