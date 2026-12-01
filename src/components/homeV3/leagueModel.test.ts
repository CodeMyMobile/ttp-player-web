import assert from "node:assert/strict";
import test from "node:test";

import type { HomeSeason } from "../../hooks/useHomeStatus";
import { homeLeagueRows, ordinal, shortLeagueName, standingsHref } from "./leagueModel";

const season = (over: Partial<HomeSeason> = {}, enrichment: HomeSeason["enrichment"] = { loading: false }): HomeSeason => ({
  id: "12",
  name: "4.5 Fall Flex League",
  endDate: "2026-12-15",
  weeksLeft: 2,
  stillToPlay: null,
  ...over,
  enrichment,
});

test("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st"]);
});

test("a league row: position badge, played and weeks left, to its dashboard", () => {
  const [row] = homeLeagueRows([season({}, { loading: false, rank: 5, total: 16, matchesPlayed: 4, matchesTotal: 15 })]);
  assert.deepEqual(row, {
    id: "12",
    name: "4.5 Fall Flex League",
    shortName: "4.5 · Fall Flex",
    badge: { place: "5th", of: "of 16", label: "5th of 16" },
    line: "4 of 15 played · 2 weeks left",
    href: "/leagues/12/dashboard",
  });
  assert.equal(standingsHref([row]), "/leagues/12/dashboard?section=standings");
});

test("before fixtures: no badge; the last week; several leagues' standings go to the list", () => {
  const rows = homeLeagueRows([
    season({ id: "1" }, { loading: false, preSeason: true, rank: 1, total: 8 }),
    season({ id: "2", weeksLeft: 1 }, { loading: false, rank: 2, total: 8, matchesPlayed: 6, matchesTotal: 7 }),
    season({ id: "3", weeksLeft: 0 }, { loading: false }),
  ]);
  assert.equal(rows[0].badge, null);
  assert.equal(rows[0].line, "Fixtures aren't out yet");
  assert.equal(rows[1].line, "6 of 7 played · 1 week left");
  assert.equal(rows[2].line, "Ends this week");
  assert.equal(standingsHref(rows), "/leagues");
});

test("short names: no League or year, the level set off", () => {
  assert.equal(shortLeagueName("4.5 Fall Flex League"), "4.5 · Fall Flex");
  assert.equal(shortLeagueName("Women's 3.5–4.0 Fall Flex League 2026"), "Women's 3.5–4.0 · Fall Flex");
  assert.equal(shortLeagueName("Men’s 4.0+ Winter Flex League 2027"), "Men’s 4.0+ · Winter Flex");
  assert.equal(shortLeagueName("Winter Doubles Ladder"), "Winter Doubles Ladder");
  assert.equal(shortLeagueName("League"), "League");
});

test("before their first match: how many to play, not a place", () => {
  const [row] = homeLeagueRows([season({ name: "Women's 3.5–4.0 Fall Flex League 2026", weeksLeft: 3 }, { loading: false, rank: 9, total: 9, matchesPlayed: 0, matchesTotal: 8 })]);
  assert.deepEqual(row.badge, { place: "8", of: "to play", label: "8 to play" });
  assert.equal(row.line, "0 of 8 played · 3 weeks left");
});
