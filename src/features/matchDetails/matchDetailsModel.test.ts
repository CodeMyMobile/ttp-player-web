import assert from "node:assert/strict";
import test from "node:test";

import {
  googleCalendarUrl,
  icsContent,
  matchCalendarEvent,
  matchWeatherLine,
  matchWeatherPlan,
  ballsLabel,
  directionLinks,
  matchStreetAddress,
  fillLabel,
  spotsSummary,
  matchFormatTitle,
  matchVenueName,
  matchWhenLine,
  matchWhenParts,
  ntrpLabel,
} from "./matchDetailsModel";

const match = (over: Record<string, unknown> = {}) => ({
  id: 525,
  match_format: "dingles",
  start_date_time: "2026-12-05T23:00:00.000Z", // 3:00 PM in Los Angeles
  timezone: "America/Los_Angeles",
  duration_minutes: 90,
  location_text: "Penmar Rec Center, 1341 Lake St, Venice, CA 90291, USA",
  latitude: "33.9969",
  longitude: "-118.4559",
  ...over,
});

test("the date line: sentence case, the range on the venue's clock, and the length", () => {
  assert.equal(matchWhenLine(match()), "Sat, Dec 5 · 3:00–4:30 PM · 1h 30m");
  assert.equal(matchWhenLine(match({ duration_minutes: null })), "Sat, Dec 5 · 3:00 PM");
  assert.deepEqual(matchWhenParts(match({ duration_minutes: 120 })), { when: "Sat, Dec 5 · 3:00–5:00 PM", length: "2h" });
  assert.equal(matchWhenLine(match({ start_date_time: null })), null);
});

test("NTRP: one number when min and max agree, a range otherwise", () => {
  assert.equal(ntrpLabel(match({ skill_level_min: "4.5", skill_level_max: "4.5" })), "NTRP 4.5");
  assert.equal(ntrpLabel(match({ skill_level_min: 4, skill_level_max: 4.5 })), "NTRP 4.0–4.5");
  assert.equal(ntrpLabel(match({ skill_level: "3.5" })), "NTRP 3.5");
  assert.equal(ntrpLabel(match({ skill_level_min: 4 })), "NTRP 4.0+");
  assert.equal(ntrpLabel(match()), null);
});

test("weather: ask within a week, say when beyond it, nothing without coordinates or once it's over", () => {
  const now = Date.parse("2026-12-02T18:00:00Z");
  assert.deepEqual(matchWeatherPlan(match(), now), { kind: "ask", lat: 33.9969, lng: -118.4559, at: "2026-12-05T15:00" });
  assert.deepEqual(matchWeatherPlan(match({ start_date_time: "2026-12-19T23:00:00Z" }), now), { kind: "later", text: "Forecast available from Sat, Dec 12" });
  assert.deepEqual(matchWeatherPlan(match({ latitude: null }), now), { kind: "none" });
  assert.deepEqual(matchWeatherPlan(match({ start_date_time: "2026-12-01T23:00:00Z" }), now), { kind: "none" });
});

test("the weather line always says the wind", () => {
  assert.deepEqual(matchWeatherLine({ temperature_f: 64, short_forecast: "Sunny", is_daytime: true, wind_mph: 5 }), { icon: "sun", text: "64° sunny · wind 5 mph", warm: true });
  assert.equal(matchWeatherLine({ temperature_f: 66, short_forecast: "Sunny", is_daytime: true, wind_mph: 3 })?.text, "66° sunny · calm");
  assert.equal(matchWeatherLine({ temperature_f: 66, short_forecast: "Sunny", is_daytime: true, wind_mph: 0 })?.text, "66° sunny · calm");
  assert.equal(matchWeatherLine({ temperature_f: 61, short_forecast: "Partly Sunny", is_daytime: true, wind_mph: 20 })?.text, "61° partly cloudy · wind 20 mph");
  assert.equal(matchWeatherLine(null), null);
});

test("calendar: '{format} at {venue}', UTC times, the address and the link; Google gets the venue's zone", () => {
  const event = matchCalendarEvent(match(), "https://thetennisplan.com/m/525");
  assert.equal(event?.title, "Dingles at Penmar Rec Center");
  assert.equal(event?.location, "Penmar Rec Center, 1341 Lake St, Venice, CA 90291, USA");
  const ics = icsContent(event!, new Date("2026-12-02T00:00:00Z"));
  assert.match(ics, /DTSTART:20261205T230000Z\r\n/);
  assert.match(ics, /DTEND:20261206T003000Z\r\n/);
  assert.match(ics, /SUMMARY:Dingles at Penmar Rec Center/);
  assert.match(ics, /LOCATION:Penmar Rec Center\\, 1341 Lake St/);
  assert.match(ics.replace(/\r\n /g, ""), /DESCRIPTION:Dingles on The Tennis Plan\.\\nMatch details: https:\/\/thetennisplan\.com\/m\/525/);
  assert.ok(ics.split("\r\n").every((line) => line.length <= 75));
  const google = new URL(googleCalendarUrl(event!));
  assert.equal(google.searchParams.get("action"), "TEMPLATE");
  assert.equal(google.searchParams.get("dates"), "20261205T230000Z/20261206T003000Z");
  assert.equal(google.searchParams.get("ctz"), "America/Los_Angeles");
  assert.equal(google.searchParams.get("text"), "Dingles at Penmar Rec Center");
  // No length on the match: the calendar still gets an end, two hours on.
  assert.equal(matchCalendarEvent(match({ duration_minutes: null }), null)?.end.toISOString(), "2026-12-06T01:00:00.000Z");
});

test("the top: the format as the title, the venue's name, and who brings balls", () => {
  assert.equal(matchFormatTitle(match()), "Dingles");
  assert.equal(matchFormatTitle(match({ match_format: "mixed_doubles" })), "Mixed doubles");
  assert.equal(matchFormatTitle(match({ match_format: null })), "Match");
  assert.equal(matchVenueName(match()), "Penmar Rec Center");
  assert.equal(ballsLabel("Host provides"), "Host brings balls");
  assert.equal(ballsLabel("BYO"), "Bring your own balls");
  assert.equal(ballsLabel("Rotate"), "Players take turns with balls");
  assert.equal(ballsLabel("New cans"), "Balls: New cans");
  assert.equal(ballsLabel(""), null);
});

test("the status card: the count, spots left or full, and the fill button", () => {
  assert.deepEqual(spotsSummary(7, 8, 1), { count: "7 of 8", rest: " · 1 spot left" });
  assert.deepEqual(spotsSummary(2, 4, 2), { count: "2 of 4", rest: " · 2 spots left" });
  assert.deepEqual(spotsSummary(4, 4, 0), { count: "4 of 4", rest: " · Full" });
  assert.deepEqual(spotsSummary(3, null, 0), { count: "3", rest: " in" });
  assert.equal(fillLabel(1), "Fill the last spot");
  assert.equal(fillLabel(3), "Fill 3 spots");
});

test("where: the street address without the venue or country, and directions to the point or the address", () => {
  assert.equal(matchStreetAddress(match()), "1341 Lake St, Venice, CA 90291");
  assert.equal(matchStreetAddress(match({ location_text: "Penmar Rec Center" })), null);
  const links = directionLinks(match());
  assert.equal(links?.apple, "https://maps.apple.com/?daddr=33.9969%2C-118.4559");
  assert.equal(links?.google, "https://www.google.com/maps/dir/?api=1&destination=33.9969%2C-118.4559");
  assert.equal(links?.waze, "https://waze.com/ul?ll=33.9969%2C-118.4559&navigate=yes");
  const byAddress = directionLinks(match({ latitude: null, longitude: null }));
  assert.match(byAddress?.google ?? "", /destination=Penmar%20Rec%20Center%2C%201341%20Lake%20St/);
  assert.match(byAddress?.waze ?? "", /^https:\/\/waze\.com\/ul\?q=Penmar/);
  assert.equal(directionLinks(match({ latitude: null, longitude: null, location_text: null })), null);
});

test("balls: an automatic 'Host provides' from before the fix is not set; real choices stay", async () => {
  const { matchBallsValue } = await import("./matchDetailsModel");
  assert.equal(matchBallsValue({ balls: "Host provides", created_at: "2026-11-20T10:00:00Z" }), "");
  assert.equal(matchBallsValue({ balls: "Host provides" }), "");
  assert.equal(matchBallsValue({ balls: "Host provides", created_at: "2026-12-10T10:00:00Z" }), "Host provides");
  assert.equal(matchBallsValue({ balls: "BYO", created_at: "2026-11-20T10:00:00Z" }), "BYO");
  assert.equal(matchBallsValue({ balls: null }), "");
});
