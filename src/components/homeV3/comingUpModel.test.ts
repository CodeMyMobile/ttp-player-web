import assert from "node:assert/strict";
import test from "node:test";

import type { League } from "../../api/leagues";
import { comingUpRows } from "./comingUpModel";

const NOW = new Date(2026, 11, 1, 9, 0);
const league = (over: Partial<League>): League => ({ id: 1, name: "League", ...over });

test("open leagues: soonest first, name and level, start, entry fee, spots when few", () => {
  const rows = comingUpRows(
    [
      league({ id: 3, name: "Spring Doubles", start_date: "2027-03-01", deadline: "2027-02-20" }),
      league({ id: 2, name: "Winter Flex League", skill_band: "4.5", start_date: "2027-01-05", deadline: "2026-12-30", cost_cents: 4000, spots_remaining: 3 }),
      league({ id: 4, name: "Later", start_date: "2027-05-01" }),
    ],
    [],
    NOW,
  );
  assert.deepEqual(rows, [
    { key: "league-2", title: "Winter Flex League · 4.5", detail: "Starts Jan 5 · $40 entry · 3 spots left", href: "/leagues/2" },
    { key: "league-3", title: "Spring Doubles", detail: "Starts Mar 1", href: "/leagues/3" },
  ]);
});

test("left out: ones they're in, full ones, ones past their deadline; one under way says join by", () => {
  const rows = comingUpRows(
    [
      league({ id: 1, name: "Mine", start_date: "2027-01-05" }),
      league({ id: 2, name: "Full", start_date: "2027-01-05", is_full: true }),
      league({ id: 3, name: "Closed", start_date: "2026-11-01", deadline: "2026-11-20" }),
      league({ id: 4, name: "4.0 Fall Flex · 4.0", skill_band: "4.0", start_date: "2026-11-15", deadline: "2026-12-10" }),
    ],
    [league({ id: 1, name: "Mine" })],
    NOW,
  );
  assert.deepEqual(rows.map((row) => [row.title, row.detail]), [["4.0 Fall Flex · 4.0", "Join by Dec 10"]]);
});
