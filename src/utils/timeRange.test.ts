import assert from "node:assert/strict";
import test from "node:test";

import { clockLabel, clockRangeLabel, durationHours, durationShort, positiveMinutes } from "./timeRange";

const LA = "America/Los_Angeles";
// 2026-12-05 15:00 in Los Angeles is 23:00 UTC.
const at = (iso: string) => new Date(iso);

test("ranges share AM/PM when they can", () => {
  assert.equal(clockRangeLabel(at("2026-12-05T23:00:00Z"), at("2026-12-06T00:30:00Z"), LA), "3:00–4:30 PM");
  assert.equal(clockRangeLabel(at("2026-12-05T19:00:00Z"), at("2026-12-05T20:30:00Z"), LA), "11:00 AM–12:30 PM");
  assert.equal(clockLabel(at("2026-12-05T23:00:00Z"), LA), "3:00 PM");
});

test("lengths, both ways", () => {
  assert.equal(durationShort(90), "1h 30m");
  assert.equal(durationShort(120), "2h");
  assert.equal(durationShort(45), "45m");
  assert.equal(durationHours(90), "1.5 hrs");
  assert.equal(durationHours(60), "1 hr");
  assert.equal(durationHours(45), "45 min");
  assert.equal(durationHours(100), "1 hr 40 min");
  assert.equal(positiveMinutes("90"), 90);
  assert.equal(positiveMinutes(0), null);
  assert.equal(positiveMinutes(null), null);
});
