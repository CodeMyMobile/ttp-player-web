import assert from "node:assert/strict";
import test from "node:test";

import type { ClassPack } from "../../api/lessonClasses";
import { circleLine, formatChip, goingLines, levelChip, packFromCents, packNudge, readRef, rememberRef, weatherLine, whenLine } from "./classPageModel";

const pack = (extra: Partial<ClassPack> = {}): ClassPack => ({
  id: 1,
  name: "5-class pack",
  lesson_count: 5,
  price_cents: 20000,
  per_class_cents: 4000,
  saves_cents: 2500,
  validity_months: 4,
  garage_reward: { points: 200, credit_cents: 1000, shop_name: "The Tennis Garage", expires_in_days: 90 },
  ...extra,
});

test("when: today and tomorrow say so", () => {
  const lesson = { date: "2026-12-03", starts_at: "2026-12-03T20:00:00", ends_at: "2026-12-03T22:00:00" };
  assert.equal(whenLine(lesson, "2026-12-03"), "Today, Thu Dec 3 · 8:00–10:00 PM");
  assert.equal(whenLine(lesson, "2026-12-02"), "Tomorrow, Thu Dec 3 · 8:00–10:00 PM");
  assert.equal(whenLine(lesson, "2026-11-30"), "Thu Dec 3 · 8:00–10:00 PM");
});

test("weather: words, the start time, and rain from 40% in amber", () => {
  const weather = { temperature_f: 64, short_forecast: "Sunny", is_daytime: true, wind_mph: 5, rain_chance: 10 };
  assert.deepEqual(weatherLine(weather, "2026-12-05T08:00:00"), { text: "64° sunny at 8:00 AM", icon: "sun", rain: null });
  assert.equal(weatherLine({ ...weather, short_forecast: "Chance Rain Showers", rain_chance: 40 }, "2026-12-05T08:00:00")?.rain, "40% chance of rain");
  assert.equal(weatherLine({ ...weather, wind_mph: 20 }, null)?.text, "64° sunny · windy");
  assert.equal(weatherLine(null, "2026-12-05T08:00:00"), null);
});

test("chips", () => {
  assert.equal(levelChip({ level: { min: 4, max: 7, label: "4.0+" } }), "Level 4.0+");
  assert.equal(levelChip({ level: null }), "All levels");
  assert.equal(formatChip({ format: "open", spots: { limit: 8, left: 8, full: false, waitlist_count: 0 } }), "Open · up to 8");
  assert.equal(formatChip({ format: "restricted", spots: { limit: null, left: null, full: false, waitlist_count: 0 } }), "Level-restricted");
});

test("who's going", () => {
  assert.deepEqual(goingLines({ count: 0, players: [], social: null }), { title: "Be the first to book", detail: null });
  assert.deepEqual(goingLines({ count: 3, players: [], social: { first_name: "Kate", via: "league", league_name: "Tuesday league" } }), {
    title: "3 players going",
    detail: "Including Kate from your Tuesday league",
  });
  assert.equal(goingLines({ count: 1, players: [], social: { first_name: "Ana", via: "circle", league_name: null } }).detail, "Including Ana from your circle");
  assert.equal(goingLines({ count: 3, players: [{ id: 1, first_name: null, photo_url: null, is_you: true }], social: null }).title, "You and 2 others going");
  assert.equal(goingLines({ count: 1, players: [{ id: 1, first_name: null, photo_url: null, is_you: true }], social: null }).title, "You're going");
});

test("circle friends whose level fits", () => {
  assert.equal(circleLine({ count: 2, players: [] }, { level: { min: 4, max: 7, label: "4.0+" } }), "2 friends from your circle play 4.0+");
  assert.equal(circleLine({ count: 1, players: [] }, { level: null }), "1 friend from your circle plays at this level");
  assert.equal(circleLine({ count: 0, players: [] }, { level: null }), null);
  assert.equal(circleLine(null, { level: null }), null);
});

test("pack nudge and the footer's pack price", () => {
  assert.deepEqual(packNudge([pack()], "Stan"), {
    title: "Coming back? Save with a class pack",
    body: "5 classes for $200 ($40 each) and 200 points at The Tennis Garage (worth $10). Use them on any of Stan's classes.",
  });
  assert.equal(packNudge([pack({ garage_reward: null })], null)?.body, "5 classes for $200 ($40 each). Use them on any of this coach's classes.");
  assert.equal(packNudge([], "Stan"), null);
  assert.equal(packFromCents([pack(), pack({ per_class_cents: 3700 })]), 3700);
  assert.equal(packFromCents([]), null);
});

test("a ?ref= is kept for this class until booking; junk isn't", () => {
  const store = new Map<string, string>();
  const storage = { setItem: (k: string, v: string) => void store.set(k, v), getItem: (k: string) => store.get(k) ?? null };
  rememberRef(77, "abc123", storage);
  rememberRef(78, "<script>", storage);
  assert.equal(readRef(77, storage), "abc123");
  assert.equal(readRef(78, storage), null);
});
