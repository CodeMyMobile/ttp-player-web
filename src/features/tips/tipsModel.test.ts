import assert from "node:assert/strict";
import test from "node:test";

import type { Tip } from "../../api/tips";
import { videoSuggestions } from "../myWeek/suggestions";
import { durationLabel, matchTipFormat, moreTips, pickTipFor, teaserDay, tipAsVideo, tipCardLine, tipMetaLine, tipTeaser } from "./tipsModel";

const tip = (slug: string, over: Partial<Tip> = {}): Tip => ({
  slug,
  title: slug,
  summary: null,
  category: "footwork",
  level: null,
  coach: null,
  video_url: `https://cdn.test/tips/${slug}/v1/video.mp4`,
  poster_url: `https://cdn.test/tips/${slug}/v1/poster.jpg`,
  thumb_url: `https://cdn.test/tips/${slug}/v1/thumb.jpg`,
  duration_seconds: 28.4,
  width: 1080,
  height: 1920,
  ...over,
});

test("the meta line: category, level when set, length", () => {
  assert.equal(tipMetaLine(tip("a", { level: "intermediate" })), "Footwork · Intermediate · 0:28");
  assert.equal(tipMetaLine(tip("a", { category: "serve", duration_seconds: null })), "Serve");
  assert.equal(durationLabel(61), "1:01");
  assert.equal(durationLabel(0), null);
});

test("more tips: same category first, never the one being watched", () => {
  const current = tip("split-step");
  const list = [tip("kick-serve", { category: "serve" }), current, tip("recovery-step"), tip("volley-reach", { category: "volley" })];
  assert.deepEqual(moreTips(list, current).map((t) => t.slug), ["recovery-step", "kick-serve", "volley-reach"]);
  assert.equal(moreTips(list, current, 1).length, 1);
});

test("in My Week a tip opens its page in the app, with the coach and length under it", () => {
  const days = [{ dayKey: "2026-12-01", start: new Date("2026-12-01T00:00:00") }] as Parameters<typeof videoSuggestions>[0];
  const [item] = videoSuggestions(days, [tipAsVideo(tip("split-step", { title: "Split-step timing", coach: { id: 5, name: "Dana Whitfield", photo_url: null, slug: null } }))]);
  assert.equal(item.href, "/tips/split-step");
  assert.equal(item.title, "Split-step timing");
  assert.equal(item.subtitle, "Dana Whitfield · 0:28");
});

const watched = (at: string) => ({ viewed: true, last_viewed_at: at, completed: true, last_completed_at: at });

test("match formats: singles, doubles (and mixed), and dingles or anything unclear as both", () => {
  assert.equal(matchTipFormat("singles"), "singles");
  assert.equal(matchTipFormat("Doubles"), "doubles");
  assert.equal(matchTipFormat("mixed_doubles"), "doubles");
  assert.equal(matchTipFormat("dingles"), "both");
  assert.equal(matchTipFormat("practice"), "both");
  assert.equal(matchTipFormat(null), "both");
});

test("the card line: the format and length, just the length for a tip that suits both", () => {
  assert.equal(tipCardLine(tip("a", { format: "doubles", duration_seconds: 35.4 })), "Doubles · 0:35");
  assert.equal(tipCardLine(tip("a", { format: "both", duration_seconds: 22 })), "0:22");
  assert.equal(tipCardLine(tip("a", { format: undefined, duration_seconds: 22 })), "0:22");
});

test("picking: first unwatched that suits, in order; all watched, the one watched longest ago; none suits, null", () => {
  const list = [
    tip("recovery", { format: "singles" }),
    tip("move-with-the-ball", { format: "doubles", progress: watched("2026-11-30T10:00:00Z") }),
    tip("cover-the-triangles", { format: "doubles" }),
    tip("split-step", { format: "both" }),
  ];
  assert.equal(pickTipFor(list, "doubles")?.slug, "cover-the-triangles");
  assert.equal(pickTipFor(list, "singles")?.slug, "recovery");
  assert.equal(pickTipFor(list, "both")?.slug, "recovery");
  const allWatched = [
    tip("a", { format: "doubles", progress: watched("2026-11-30T10:00:00Z") }),
    tip("b", { format: "doubles", progress: watched("2026-11-20T10:00:00Z") }),
  ];
  assert.equal(pickTipFor(allWatched, "doubles")?.slug, "b");
  assert.equal(pickTipFor([tip("x", { format: "singles" })], "doubles"), null);
  // Viewed but not finished still counts as unwatched.
  assert.equal(pickTipFor([tip("y", { format: "doubles", progress: { viewed: true, last_viewed_at: "t", completed: false, last_completed_at: null } })], "doubles")?.slug, "y");
});

test("the teaser: matches within a week only, with its day and length", () => {
  const now = new Date("2026-12-01T09:00:00").getTime();
  const sat = new Date("2026-12-05T15:00:00").getTime();
  const list = [tip("cover-the-triangles", { format: "doubles", duration_seconds: 35 })];
  assert.deepEqual(tipTeaser({ source: "match", startsAt: sat, matchFormat: "doubles" }, list, now)?.line, "Before Saturday · 0:35 tip");
  assert.equal(tipTeaser({ source: "groupLesson", startsAt: sat, matchFormat: null }, list, now), null);
  assert.equal(tipTeaser({ source: "match", startsAt: now + 8 * 86_400_000, matchFormat: "doubles" }, list, now), null);
  assert.equal(tipTeaser({ source: "match", startsAt: sat, matchFormat: "singles" }, list, now), null);
  assert.equal(teaserDay(new Date("2026-12-01T18:00:00").getTime(), now), "today");
  assert.equal(teaserDay(new Date("2026-12-02T08:00:00").getTime(), now), "tomorrow");
});
