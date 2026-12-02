import assert from "node:assert/strict";
import test from "node:test";

import { inviteList, shortReasons, timeAgo, waitingLine } from "./fillModel";

test("suggestion reasons, short: matches together, the court, level", () => {
  assert.equal(shortReasons(["Played together 10 times", "Plays at Penmar", "Level 4.5"]), "10 matches together · Penmar");
  assert.equal(shortReasons(["Played together once", "Level 4.5"]), "1 match together · 4.5");
  assert.equal(shortReasons(["Plays at this court", "Lives nearby"]), "Plays here · Nearby");
  assert.equal(shortReasons([]), null);
  assert.equal(shortReasons(undefined), null);
});

test("time ago", () => {
  const now = new Date("2026-12-02T18:00:00Z");
  assert.equal(timeAgo("2026-12-02T17:59:40Z", now), "just now");
  assert.equal(timeAgo("2026-12-02T17:55:00Z", now), "5 min ago");
  assert.equal(timeAgo("2026-12-02T15:00:00Z", now), "3h ago");
  assert.equal(timeAgo("2026-12-01T12:00:00Z", now), "yesterday");
  assert.equal(timeAgo("2026-11-28T12:00:00Z", now), "4 days ago");
  assert.equal(timeAgo(null, now), null);
  assert.equal(timeAgo("nope", now), null);
});

test("the Invites list: once each, the best news, friendly words only", () => {
  const now = new Date("2026-12-02T18:00:00Z");
  const rows = inviteList(
    [
      { playerId: 1, name: "Danny Eide", status: "pending", at: "2026-12-02T17:59:50Z" },
      { playerId: 2, name: "Sebastian Burkhardt", status: "declined", at: "2026-12-02T16:00:00Z" },
      { playerId: 3, name: "Adam Luftig", status: "pending", at: "2026-12-02T17:00:00Z" },
      { playerId: 4, name: "Kai Ward", status: "accepted", at: "2026-12-01T10:00:00Z" },
      { playerId: 6, name: "Mia Chen", status: "pending", at: "2026-12-02T12:00:00Z" },
      { playerId: null, name: "Pending invite", status: "", at: null },
    ],
    [
      { playerId: 1, name: "Danny Eide", status: "sms_sent", at: "2026-12-02T10:00:00Z" },
      { playerId: 5, name: "Grant Hill", status: "sms_sent", at: "2026-12-02T15:00:00Z" },
      { playerId: 7, name: "Ivan Cho", status: "sms_failed", at: "2026-12-02T15:00:00Z" },
      { playerId: 8, name: "Jade Moss", status: "missing_phone", at: "2026-12-02T15:00:00Z" },
      { playerId: 9, name: "Hugo Bell", status: "viewed", at: "2026-12-02T14:00:00Z" },
    ],
    [],
    [6],
    now,
  );
  assert.deepEqual(
    rows.map((row) => [row.name, row.label]),
    [
      ["Danny Eide", "Invited · just now"],
      ["Adam Luftig", "Invited · 1h ago"],
      ["Grant Hill", "Texted · no reply yet"],
      ["Hugo Bell", "Texted · no reply yet"],
      ["Pending invite", "Invited"],
      ["Ivan Cho", "Text didn't send"],
      ["Jade Moss", "No mobile number"],
      ["Mia Chen", "Waitlisted"],
      ["Kai Ward", "Joined"],
      ["Sebastian Burkhardt", "Can't make it"],
    ],
  );
  assert.ok(rows.every((row) => !/sms_|pending|declined|accepted|missing/.test(row.label)));
  assert.equal(waitingLine(rows), "5 invited · waiting for a reply");
  assert.equal(waitingLine([]), null);
  // In the match beats anything the invite says.
  assert.equal(inviteList([{ playerId: 2, name: "S", status: "declined" }], [], [2], [], now)[0].label, "Joined");
});

test("nudge: unanswered invites only, once a day", () => {
  const now = new Date("2026-12-02T18:00:00Z");
  const rows = inviteList(
    [
      { playerId: 1, name: "Danny Eide", status: "pending", at: "2026-12-02T10:00:00Z", inviteId: 40 },
      { playerId: 2, name: "Liam Ortiz", status: "pending", at: "2026-12-01T10:00:00Z", inviteId: 41, nudgedAt: "2026-12-02T15:00:00Z" },
      { playerId: 3, name: "Kai Ward", status: "pending", at: "2026-11-30T10:00:00Z", inviteId: 42, nudgedAt: "2026-12-01T17:00:00Z" },
      { playerId: 4, name: "Sebastian Lopez", status: "declined", inviteId: 43 },
      { playerId: 5, name: "Mia Chen", status: "expired", inviteId: 44 },
    ],
    [{ playerId: 6, name: "Grant Hill", status: "sms_sent" }],
    [],
    [],
    now,
  );
  const byName = Object.fromEntries(rows.map((row) => [row.name, row.nudge]));
  assert.deepEqual(byName["Danny Eide"], { inviteId: 40, wait: null });
  assert.deepEqual(byName["Liam Ortiz"], { inviteId: 41, wait: "Nudged 3h ago" });
  assert.deepEqual(byName["Kai Ward"], { inviteId: 42, wait: null });
  assert.equal(byName["Sebastian Lopez"], null);
  assert.equal(byName["Mia Chen"], null);
  assert.equal(byName["Grant Hill"], null);
});
