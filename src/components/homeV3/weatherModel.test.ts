import assert from "node:assert/strict";
import test from "node:test";

import type { WeekItem } from "../../features/myWeek/types";
import type { UpNextEntry } from "../../utils/homeUpNext";
import { weatherLabel, weatherQuery, weatherView } from "./weatherModel";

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
  assert.equal(weatherLabel({ temperature_f: 58, short_forecast: "Chance Light Rain" }), "58° rain");
  assert.equal(weatherLabel({ temperature_f: null, short_forecast: "Sunny" }), "sunny");
  assert.equal(weatherLabel(null), null);
});

test("the icon, the short word and the colour from NWS's forecast", () => {
  const view = (short_forecast: string, extra = {}) => weatherView({ temperature_f: 64, short_forecast, is_daytime: true, wind_mph: 5, ...extra });
  assert.deepEqual(view("Sunny"), { text: "64° sunny", icon: "sun", warm: true });
  assert.deepEqual(view("Mostly Sunny"), { text: "64° sunny", icon: "sun", warm: true });
  assert.deepEqual(view("Partly Sunny"), { text: "64° partly cloudy", icon: "partSun", warm: true });
  assert.deepEqual(view("Mostly Cloudy"), { text: "64° cloudy", icon: "cloud", warm: false });
  assert.deepEqual(view("Chance Rain Showers"), { text: "64° showers", icon: "rain", warm: false });
  assert.deepEqual(view("Light Rain"), { text: "64° rain", icon: "rain", warm: false });
  // Night: a moon, and not warm.
  assert.deepEqual(view("Clear", { is_daytime: false }), { text: "64° clear", icon: "moon", warm: false });
  assert.deepEqual(view("Partly Cloudy", { is_daytime: false }), { text: "64° partly cloudy", icon: "partMoon", warm: false });
  // Windy over 15 mph: the wind icon, and "· windy" after the condition.
  assert.deepEqual(view("Sunny", { wind_mph: 20 }), { text: "64° sunny · windy", icon: "wind", warm: true });
  assert.equal(view("Sunny", { wind_mph: 15 })?.icon, "sun", "15 mph isn't over 15");
  // Anything else: the words, no icon.
  assert.deepEqual(view("Patchy Fog"), { text: "64° patchy fog", icon: null, warm: false });
  assert.deepEqual(view("Chance Showers And Thunderstorms"), { text: "64° chance showers and thunderstorms", icon: null, warm: false });
  // An older API without isDaytime or wind: day, not windy.
  assert.deepEqual(weatherView({ temperature_f: 64, short_forecast: "Sunny" }), { text: "64° sunny", icon: "sun", warm: true });
});
