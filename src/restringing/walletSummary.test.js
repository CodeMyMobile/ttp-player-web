import assert from "node:assert/strict";
import test from "node:test";

import {
  hasWalletToShow,
  shopPointsLine,
  walletCreditLine,
  walletDollars,
  walletEntryLine,
  walletExpiryLine,
  walletPointsLine,
} from "./walletSummary.js";

const wallet = {
  loyalty_enabled: true,
  points: 153,
  redeemable_cents: 500,
  redeem_block_cents: 500,
  points_to_next_reward: 47,
  credit_cents: 8400,
  next_expiry: { expires_at: "2027-02-13T18:00:00.000Z", points: 50 },
};

test("worth showing when loyalty is on or they hold something", () => {
  assert.equal(hasWalletToShow(null), false);
  assert.equal(hasWalletToShow({ loyalty_enabled: false, points: 0, credit_cents: 0 }), false);
  assert.equal(hasWalletToShow({ loyalty_enabled: false, points: 0, credit_cents: 500 }), true);
  assert.equal(hasWalletToShow({ loyalty_enabled: true, points: 0, credit_cents: 0 }), true);
});

test("points: what they can use, or how close they are", () => {
  assert.equal(walletPointsLine(wallet), "153 points · $5 off to use");
  assert.equal(
    walletPointsLine({ ...wallet, points: 47, redeemable_cents: 0, points_to_next_reward: 53 }),
    "47 points · 53 more to your next $5 off",
  );
  assert.equal(walletPointsLine({ ...wallet, points: 1, redeemable_cents: 0, points_to_next_reward: 99 }), "1 point · 99 more to your next $5 off");
  assert.equal(walletPointsLine({ loyalty_enabled: false, points: 0 }), null);
});

test("credit and expiry lines", () => {
  assert.equal(walletCreditLine(wallet), "$84 store credit");
  assert.equal(walletCreditLine({ credit_cents: 0 }), null);
  assert.equal(walletExpiryLine(wallet), "50 points expire Feb 13, 2027");
  assert.equal(walletExpiryLine({ next_expiry: null }), null);
  assert.equal(walletDollars(8450), "$84.50");
});

test("history lines", () => {
  assert.deepEqual(walletEntryLine({ kind: "points", amount: 48, reason: "order_earned" }), { label: "Earned on an order", change: "+48 points" });
  assert.deepEqual(walletEntryLine({ kind: "credit", amount: -500, reason: "order_redeemed" }), { label: "Used on an order", change: "−$5" });
  assert.deepEqual(walletEntryLine({ kind: "points", amount: -10, reason: "shop_adjustment" }), { label: "Taken off by the shop", change: "−10 points" });
  assert.deepEqual(walletEntryLine({ kind: "credit", amount: 8400, reason: "consignment_sale" }), { label: "Your consigned racket sold", change: "+$84" });
  assert.deepEqual(walletEntryLine({ kind: "points", amount: 25, reason: "match_organised" }), { label: "Organised a match", change: "+25 points" });
  assert.deepEqual(walletEntryLine({ kind: "points", amount: 5, reason: "match_played" }), { label: "Played a match", change: "+5 points" });
});

test("the shop page's points line: balance and what's ready, or how close, plus credit", () => {
  const base = { loyalty_enabled: true, redeem_block_cents: 500 };
  assert.equal(shopPointsLine({ ...base, points: 192, redeemable_cents: 500 }), "192 points · $5 off ready");
  assert.equal(shopPointsLine({ ...base, points: 45, redeemable_cents: 0, points_to_next_reward: 55 }), "45 points · 55 more to $5 off");
  assert.equal(
    shopPointsLine({ ...base, points: 192, redeemable_cents: 500, credit_cents: 1200 }),
    "192 points · $5 off ready · $12 store credit",
  );
  assert.equal(shopPointsLine({ loyalty_enabled: false, points: 0, credit_cents: 850 }), "$8.50 store credit");
});

test("signed out, or nothing held yet: what the shop gives, or nothing", () => {
  assert.equal(shopPointsLine(null, { points_per_dollar: 1 }), "Earn 1 point per $1 here");
  assert.equal(shopPointsLine(null, null), null);
  assert.equal(shopPointsLine({ loyalty_enabled: false, points: 0 }, null), null);
});
