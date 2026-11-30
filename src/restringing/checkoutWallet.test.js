import assert from "node:assert/strict";
import test from "node:test";

import { checkoutWalletOptions, planCheckoutWallet } from "./checkoutWallet.js";

const wallet = {
  loyalty_enabled: true,
  points: 253,
  redeemable_points: 200,
  redeem_block_points: 100,
  redeem_block_cents: 500,
  points_to_next_reward: 47,
  credit_cents: 2000,
};

test("what can go on the order: whole blocks, no more than it costs", () => {
  assert.equal(checkoutWalletOptions(null, 5000), null);
  assert.equal(checkoutWalletOptions(wallet, 5256).maxPoints, 200);
  // A $12 order fits two $5 blocks; a $4 one fits none.
  assert.equal(checkoutWalletOptions({ ...wallet, redeemable_points: 500 }, 1200).maxPoints, 200);
  assert.equal(checkoutWalletOptions(wallet, 400).maxPoints, 0);
  assert.equal(checkoutWalletOptions(wallet, 5256).availableCredit, 2000);
});

test("credit takes what's left after points", () => {
  const options = checkoutWalletOptions(wallet, 5256);
  assert.deepEqual(planCheckoutWallet(options, 5256, { points: 100 }), { points: 100, pointsCents: 500, creditCents: 0 });
  assert.deepEqual(planCheckoutWallet(options, 5256, { points: 100, useCredit: true }), { points: 100, pointsCents: 500, creditCents: 2000 });
  // Enough credit to cover the rest exactly.
  const rich = checkoutWalletOptions({ ...wallet, credit_cents: 9000 }, 5256);
  assert.deepEqual(planCheckoutWallet(rich, 5256, { points: 100, useCredit: true }), { points: 100, pointsCents: 500, creditCents: 4756 });
  // Never more points than fit, and only whole blocks.
  assert.equal(planCheckoutWallet(options, 5256, { points: 950 }).points, 200);
  assert.equal(planCheckoutWallet(options, 5256, { points: 150 }).points, 100);
  assert.deepEqual(planCheckoutWallet(null, 5256, { points: 100 }), { points: 0, pointsCents: 0, creditCents: 0 });
});
