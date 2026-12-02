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

test("a match with open spots: format, time, venue, who's in, Share, then the next booking", () => {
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
  assert.equal(card?.detail, "Penmar Rec Center");
  assert.equal(card?.players?.countText, "2 of 8");
  assert.equal(card?.players?.restText, " in · 6 spots left");
  assert.equal(card?.playersHref, "/matches/525");
  assert.equal(card?.shareMatchId, "525");
  assert.equal(card?.shareLabel, "Share");
  assert.equal(card?.href, "/matches/525");
  assert.match(card?.directionsUrl ?? "", /maps\/search/);
  assert.match(card?.then?.text ?? "", /^Then Thu 9:00\sAM · Chaparal Friday liveball$/);
  assert.equal(card?.then?.href, "/group-lessons/9");
});

test("a full match has no Share to fill; a league match says so; a lesson shows its name", () => {
  const full = upNextCard(buildUpNext(week([dingles({ player_limit: 2 })]), MORNING));
  assert.equal(full?.detail, "Penmar Rec Center");
  assert.equal(full?.players?.restText, " in · Full");
  assert.equal(full?.players?.open, 0);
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
  assert.equal(lesson?.players, null);
});

test("nothing booked: no card", () => {
  assert.equal(upNextCard(buildUpNext(week([]), MORNING)), null);
});

test("the forecast goes after the venue", () => {
  const upNext = buildUpNext(week([dingles()]), MORNING);
  const sunny = { text: "64° sunny", icon: "sun" as const, warm: true };
  assert.equal(upNextCard(upNext, sunny)?.detail, "Penmar Rec Center · 64° sunny");
  assert.deepEqual(upNextCard(upNext, sunny)?.detailParts, { before: "Penmar Rec Center", weather: sunny, after: null });
  assert.equal(upNextCard(upNext, null)?.detail, "Penmar Rec Center");
});

test("one spot left: the row says so and the button is just Share (Invite for the host)", () => {
  const card = upNextCard(buildUpNext(week([dingles({ player_limit: 3 })]), MORNING));
  assert.equal(card?.players?.restText, " in · 1 spot left");
  assert.equal(card?.shareLabel, "Share");
  const hosting = { ...dingles({ player_limit: 3 }), iHost: true };
  assert.equal(upNextCard(buildUpNext(week([hosting]), MORNING))?.shareLabel, "Invite");
});

const roster = (names: string[], photo = false): WeekPerson[] =>
  names.map((name) => ({ id: name, name, photoUrl: photo ? `https://img.test/${name.split(" ")[0]}.jpg` : null }));

test("7 of 8: four faces in the match's order, +3, an open seat, and a label naming two", () => {
  const names = ["Samuel Fox", "Paul Cochrane", "Ana Ruiz", "Ben Lee", "Cara Diaz", "Dev Patel", "Eli Moss"];
  const match = { ...dingles(), people: roster(names.filter((name) => name !== "Paul Cochrane")), roster: roster(names) };
  const players = upNextCard(buildUpNext(week([match]), MORNING))?.players;
  assert.deepEqual(players?.avatars.map((avatar) => avatar.initials), ["SF", "PC", "AR", "BL"]);
  assert.equal(players?.more, 3);
  assert.equal(players?.open, 1);
  assert.equal(players?.countText, "7 of 8");
  assert.equal(players?.restText, " in · 1 spot left");
  assert.equal(players?.ariaLabel, "7 of 8 players in: Samuel, Paul, and 5 others");
});

test("2 of 4 with photos: two faces, no +N; without a roster the others still show", () => {
  const names = ["Samuel Fox", "Paul Cochrane"];
  const match = { ...dingles({ player_limit: 4 }), roster: roster(names, true) };
  const players = upNextCard(buildUpNext(week([match]), MORNING))?.players;
  assert.equal(players?.avatars.length, 2);
  assert.equal(players?.avatars[0].photoUrl, "https://img.test/Samuel.jpg");
  assert.equal(players?.more, 0);
  assert.equal(players?.ariaLabel, "2 of 4 players in: Samuel and Paul");
  assert.equal(players?.restText, " in · 2 spots left");

  const older = upNextCard(buildUpNext(week([dingles({ player_limit: 4 })]), MORNING))?.players;
  assert.deepEqual(older?.avatars.map((avatar) => avatar.name), ["Samuel Fox"]);
  assert.equal(older?.more, 1);
  assert.equal(older?.ariaLabel, "2 of 4 players in: Samuel and 1 other");
});

test("the time: a lesson's end gives a range, a match's duration gives its length, neither leaves it", () => {
  const range = upNextCard(
    buildUpNext(
      week([
        item({
          id: "groupLesson:4",
          source: "groupLesson",
          type: "lesson",
          dayKey: "2026-11-14",
          hour: 15,
          title: "Liveball 4.5",
          raw: { start_date_time: "2026-11-14T15:00:00.000Z", end_date_time: "2026-11-14T16:30:00.000Z" },
        }),
      ]),
      MORNING,
    ),
  );
  assert.match(range?.when ?? "", /^Tomorrow · 3:00–4:30\sPM$/);
  assert.match(upNextCard(buildUpNext(week([dingles({ duration_minutes: 90 })]), MORNING))?.when ?? "", /^Tomorrow · 3:00\sPM · 1\.5 hrs$/);
  assert.match(upNextCard(buildUpNext(week([dingles()]), MORNING))?.when ?? "", /^Tomorrow · 3:00\sPM$/);
});
