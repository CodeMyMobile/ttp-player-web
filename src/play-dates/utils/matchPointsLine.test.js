import assert from "node:assert/strict";
import test from "node:test";

import { matchPointsLine } from "./matchPointsLine.js";

const summary = (overrides = {}) => ({
  enabled: true,
  vendor: { id: 1, name: "The Tennis Garage" },
  host_points: 25,
  player_points: 5,
  monthly_cap: 8,
  organised_this_month: 0,
  played_this_month: 0,
  wallet: { points: 150, redeemable_cents: 500, redeem_block_cents: 500, points_to_next_reward: 50 },
  ...overrides,
});

test("off: nothing to say", () => {
  assert.equal(matchPointsLine(null), null);
  assert.equal(matchPointsLine({ enabled: false }), null);
});

test("one match: the balance and the points it earns", () => {
  assert.deepEqual(matchPointsLine(summary()), {
    balance: "You have 150 points at The Tennis Garage · $5 off to use.",
    earn: "Organise this match and earn 25 more points at The Tennis Garage once it's played.",
  });
  const close = matchPointsLine(summary({ wallet: { points: 75, redeemable_cents: 0, redeem_block_cents: 500, points_to_next_reward: 25 } }));
  assert.equal(close.balance, "You have 75 points at The Tennis Garage · 25 more to your next $5 off.");
});

test("no points yet: just what it earns", () => {
  assert.deepEqual(matchPointsLine(summary({ wallet: { points: 0 } })), {
    balance: null,
    earn: "Organise this match and earn 25 points at The Tennis Garage once it's played.",
  });
});

test("several matches, and the monthly cap", () => {
  assert.equal(matchPointsLine(summary(), 3).earn, "Organise these matches and earn 25 points at The Tennis Garage for each once they're played.");
  assert.equal(
    matchPointsLine(summary({ organised_this_month: 6 }), 3).earn,
    "Organise these matches and earn 25 points at The Tennis Garage for each once they're played (up to 2 more this month).",
  );
  assert.equal(
    matchPointsLine(summary({ organised_this_month: 8 })).earn,
    "You've earned organising points for 8 matches this month, the most there is. You'll earn them again next month.",
  );
});
