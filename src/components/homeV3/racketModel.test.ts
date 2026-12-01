import assert from "node:assert/strict";
import test from "node:test";

import { progressLabel, racketDue, readyLine, sinceLine } from "./racketModel";

const NOW = Date.parse("2026-12-01T17:00:00Z");
const daysAgo = (days: number) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();

test("due at 8 matches or 60 days, whichever first", () => {
  assert.deepEqual(racketDue({ matches: 11, since: daysAgo(30), now: NOW }), { due: true, overdue: true, percent: 100, matches: 11, days: 30 });
  assert.deepEqual(racketDue({ matches: 2, since: daysAgo(61), now: NOW }), { due: true, overdue: true, percent: 100, matches: 2, days: 61 });
  assert.deepEqual(racketDue({ matches: 8, since: daysAgo(20), now: NOW }), { due: true, overdue: false, percent: 100, matches: 8, days: 20 });
  assert.deepEqual(racketDue({ matches: 6, since: daysAgo(10), now: NOW }), { due: false, overdue: false, percent: 75, matches: 6, days: 10 });
  assert.equal(racketDue({ matches: 3, since: null, now: NOW }), null);
});

test("copy: matches since the last restring; the bar's label says what it measures", () => {
  assert.equal(sinceLine({ due: true, percent: 100, matches: 11, days: 30 }), "11 matches since your last restring");
  assert.equal(sinceLine({ due: true, overdue: true, percent: 100, matches: 11, days: 30 }), "Overdue · 11 matches since your last restring");
  assert.equal(sinceLine({ due: true, overdue: false, percent: 100, matches: 8, days: 20 }), "8 matches since your last restring");
  assert.equal(sinceLine({ due: true, percent: 100, matches: 1, days: 20 }), "1 match since your last restring");
  assert.equal(sinceLine({ due: true, percent: 100, matches: 0, days: 75 }), "75 days since your last restring");
  assert.match(progressLabel({ due: true, percent: 100, matches: 11, days: 30 }), /restring reminder/);
  assert.doesNotMatch(progressLabel({ due: true, percent: 100, matches: 11, days: 30 }), /wear/);
});

test("ready line from the shop's turnaround", () => {
  const tuesday = new Date("2026-12-01T17:00:00");
  assert.equal(readyLine(1, tuesday), "Ready tomorrow");
  assert.equal(readyLine(2, tuesday), "Ready Thu");
  assert.equal(readyLine(0, tuesday), "Ready today");
  assert.equal(readyLine(null, tuesday), null);
});
