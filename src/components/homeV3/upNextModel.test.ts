import assert from "node:assert/strict";
import test from "node:test";

import type { WeekDayItems, WeekItem, WeekPerson } from "../../features/myWeek/types";
import { buildUpNext } from "../../utils/homeUpNext";
import { upNextCard } from "./upNextModel";

const at = (dayKey: string, hour: number) => new Date(`${dayKey}T${String(hour).padStart(2, "0")}:00:00`).getTime();

const item = (over: Partial<WeekItem> & { dayKey: string; hour?: number }): WeekItem => {
  const { hour = 12, ...rest } = over;
  return {
    id: "match:1",
    source: "match",
    type: "match",
    state: "booked",
    needsResponse: false,
    time: { kind: "fixed", startsAt: at(over.dayKey, hour) },
    title: "Match",
    subtitle: null,
    people: [],
    reason: null,
    actions: ["open"],
    href: "/matches/1",
    raw: null,
    ...rest,
  };
};

const week = (items: WeekItem[]): WeekDayItems[] =>
  ["2026-11-13", "2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"].map((dayKey) => ({
    dayKey,
    items: items.filter((entry) => entry.dayKey === dayKey),
    load: 0,
    hasWaiting: false,
  }));

const person = (name: string): WeekPerson => ({ id: name, name, photoUrl: null });
const MORNING = at("2026-11-13", 8);

const dingles = (over: Record<string, unknown> = {}) =>
  item({
    id: "match:525",
    dayKey: "2026-11-14",
    hour: 15,
    href: "/matches/525",
    people: [person("Samuel Fox")],
    raw: { id: 525, match_format: "dingles", player_limit: 8, location_text: "Penmar Rec Center, 1341 Lake St, Venice, CA 90291, USA", ...over },
  });

test("a match with open spots: format, time, venue and count, Share to fill, then the next booking", () => {
  const card = upNextCard(
    buildUpNext(
      week([
        dingles(),
        item({ id: "groupLesson:9", source: "groupLesson", type: "lesson", dayKey: "2026-11-19", hour: 9, title: "Chaparal Friday liveball", href: "/group-lessons/9" }),
      ]),
      MORNING,
    ),
  );
  assert.equal(card?.label, "Up next · Dingles");
  assert.match(card?.when ?? "", /^Tomorrow · 3:00\sPM$/);
  assert.equal(card?.detail, "Penmar Rec Center · 2 of 8 in");
  assert.equal(card?.shareMatchId, "525");
  assert.equal(card?.href, "/matches/525");
  assert.match(card?.directionsUrl ?? "", /maps\/search/);
  assert.match(card?.then?.text ?? "", /^Then Thu 9:00\sAM · Chaparal Friday liveball$/);
  assert.equal(card?.then?.href, "/group-lessons/9");
});

test("a full match has no Share to fill; a league match says so; a lesson shows its name", () => {
  const full = upNextCard(buildUpNext(week([dingles({ player_limit: 2 })]), MORNING));
  assert.equal(full?.detail, "Penmar Rec Center · 2 of 2 in");
  assert.equal(full?.shareMatchId, null);
  assert.equal(full?.then, null);

  const league = upNextCard(buildUpNext(week([dingles({ is_league_match: true, player_limit: 2 })]), MORNING));
  assert.equal(league?.label, "Up next · League match");
  assert.equal(league?.shareMatchId, null);

  const lesson = upNextCard(
    buildUpNext(
      week([item({ id: "groupLesson:4", source: "groupLesson", type: "lesson", dayKey: "2026-11-13", hour: 20, title: "Liveball 4.5", subtitle: "Stoner Park, 1835 Stoner Ave, Los Angeles, CA 90025, USA" })]),
      MORNING,
    ),
  );
  assert.equal(lesson?.label, "Up next · Group lesson");
  assert.equal(lesson?.detail, "Liveball 4.5 · Stoner Park");
  assert.equal(lesson?.shareMatchId, null);
});

test("nothing booked: no card", () => {
  assert.equal(upNextCard(buildUpNext(week([]), MORNING)), null);
});

test("the forecast goes after the venue", () => {
  const upNext = buildUpNext(week([dingles()]), MORNING);
  const sunny = { text: "64° sunny", icon: "sun" as const, warm: true };
  assert.equal(upNextCard(upNext, sunny)?.detail, "Penmar Rec Center · 64° sunny · 2 of 8 in");
  assert.deepEqual(upNextCard(upNext, sunny)?.detailParts, { before: "Penmar Rec Center", weather: sunny, after: "2 of 8 in" });
  assert.equal(upNextCard(upNext, null)?.detail, "Penmar Rec Center · 2 of 8 in");
});

test("one spot left: the button says so", () => {
  const card = upNextCard(buildUpNext(week([dingles({ player_limit: 3 })]), MORNING));
  assert.equal(card?.detail, "Penmar Rec Center · 2 of 3 in");
  assert.equal(card?.shareLabel, "1 spot left · Share");
  assert.equal(upNextCard(buildUpNext(week([dingles()]), MORNING))?.shareLabel, "Share to fill");
});
