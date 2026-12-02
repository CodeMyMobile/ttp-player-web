import assert from "node:assert/strict";
import test from "node:test";

import type { Tip } from "../../api/tips";
import { videoSuggestions } from "../myWeek/suggestions";
import { durationLabel, moreTips, tipAsVideo, tipMetaLine } from "./tipsModel";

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
