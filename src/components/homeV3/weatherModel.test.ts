import assert from "node:assert/strict";
import test from "node:test";

import type { WeekItem } from "../../features/myWeek/types";
import type { UpNextEntry } from "../../utils/homeUpNext";
import { weatherLabel, weatherQuery } from "./weatherModel";

const entry = (item: Partial<WeekItem>): UpNextEntry =>
  ({
    item: {
      id: "match:525",
      source: "match",
      type: "match",
      state: "booked",
      needsResponse: false,
      dayKey: "2026-12-05",
      time: { kind: "fixed", startsAt: Date.parse("2026-12-05T23:00:00Z") },
      title: "Match",
      subtitle: null,
      people: [],
      reason: null,
      actions: [],
      href: "/matches/525",
      raw: null,
      ...item,
    },
  }) as unknown as UpNextEntry;

test("a match: its coordinates, and its instant on its venue's clock", () => {
  // 23:00 UTC on Dec 5 is 3 PM in Los Angeles.
  const query = weatherQuery(entry({ raw: { latitude: "33.9969", longitude: "-118.4559", timezone: "America/Los_Angeles" } }));
  assert.deepEqual(query, { lat: 33.9969, lng: -118.4559, at: "2026-12-05T15:00" });
});

test("a lesson: its wall clock, as the week read it", () => {
  const startsAt = new Date(2026, 11, 4, 9, 0).getTime(); // 9 AM read onto the browser's clock
  const query = weatherQuery(entry({ source: "groupLesson", time: { kind: "fixed", startsAt }, raw: { latitude: 34.02, longitude: -118.45 } }));
  assert.deepEqual(query, { lat: 34.02, lng: -118.45, at: "2026-12-04T09:00" });
});

test("no coordinates, or no set time: no weather", () => {
  assert.equal(weatherQuery(entry({ raw: { location_text: "Penmar" } })), null);
  assert.equal(weatherQuery(entry({ raw: { latitude: 0, longitude: 0 } })), null, "0,0 is a missing location, not the sea");
  assert.equal(weatherQuery(entry({ time: { kind: "flexible", label: "Due by Sun" }, raw: { latitude: 34, longitude: -118 } })), null);
  assert.equal(weatherQuery(null), null);
});

test("the words: temperature and the forecast in lower case", () => {
  assert.equal(weatherLabel({ temperature_f: 64, short_forecast: "Sunny" }), "64° sunny");
  assert.equal(weatherLabel({ temperature_f: 58, short_forecast: "Chance Light Rain" }), "58° chance light rain");
  assert.equal(weatherLabel({ temperature_f: null, short_forecast: "Sunny" }), "sunny");
  assert.equal(weatherLabel(null), null);
});
