import assert from "node:assert/strict";
import test from "node:test";

import { bringFriendLine, garageCard, packProgress, zonedWallToDate } from "./confirmationModel";

test("venue wall clocks become the right instant, either side of daylight saving", () => {
  // PST (UTC-8) in December, PDT (UTC-7) in July.
  assert.equal(zonedWallToDate("2026-12-03T20:00:00")?.toISOString(), "2026-12-04T04:00:00.000Z");
  assert.equal(zonedWallToDate("2026-07-04T09:30:00")?.toISOString(), "2026-07-04T16:30:00.000Z");
  assert.equal(zonedWallToDate("nope"), null);
});

test("the pack card after this booking", () => {
  const card = packProgress({ purchaseId: 1, name: "5-class pack", total: 5, left: 4, used: 1, expiresAt: "2027-04-03T19:00:00Z" }, "Stan");
  assert.equal(card.title, "Your 5-class pack");
  assert.equal(card.left, "4 left");
  assert.deepEqual(card.segments, ["used", "left", "left", "left", "left"]);
  assert.equal(card.detail, "Use them on any of Stan's classes · expires Apr 3");
  assert.equal(packProgress({ purchaseId: 1, name: "5-class pack", total: 5, left: 0, used: 5, expiresAt: null }, null).left, "All used");
});

test("the Garage card only when the pack earned points", () => {
  assert.deepEqual(garageCard({ points: 200, credit_cents: 1000, shop_name: "The Tennis Garage", expires_in_days: 90 }), {
    kicker: "Unlocked with your pack",
    title: "200 points at The Tennis Garage",
    body: "Worth $10, and they're in your wallet. Use them on a restring, strings or a new racket. Valid for 90 days.",
  });
  assert.deepEqual(garageCard({ points: 20, credit_cents: 100, shop_name: "The Tennis Garage", expires_in_days: 90 }, "class"), {
    kicker: "Earned with this class",
    title: "20 points at The Tennis Garage",
    body: "Worth $1. They go into your wallet once your payment clears. Use them on a restring, strings or a new racket. Valid for 90 days.",
  });
  assert.equal(garageCard(null), null);
});

test("bring a friend", () => {
  assert.equal(bringFriendLine(3), "3 spots left. Let them know you're going.");
  assert.equal(bringFriendLine(1), "1 spot left. Let them know you're going.");
  assert.equal(bringFriendLine(0), "The class is full now, but they can join the waitlist.");
  assert.equal(bringFriendLine(null), "Let them know you're going.");
});
