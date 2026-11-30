import assert from "node:assert/strict";
import test from "node:test";

import {
  payLinkCostLines,
  payLinkPointsToEarnLine,
  payLinkWalletOptions,
  planPayLinkWallet,
  payLinkWalletErrorMessage,
  addOnQuantity,
  payLinkAddOnErrorMessage,
  applyRestringingPayLinkDiscountCode,
  payLinkDiscountErrorMessage,
  removeRestringingPayLinkDiscountCode,
  buildVendorTelHref,
  createRestringingPayLinkCheckout,
  formatPayLinkMoney,
  formatVendorHours,
  getItemSpecs,
  getRestringingPayLink,
  isRestringingPayLinkPaid,
  isPayLinkDemoMode,
  shouldShowAccountPrompt,
} from "./restringingPayLinks";

test("formatPayLinkMoney formats cents as USD", () => {
  assert.equal(formatPayLinkMoney(2999), "$29.99");
  assert.equal(formatPayLinkMoney(null), "$0.00");
});

test("buildVendorTelHref strips display formatting from vendor phone", () => {
  assert.equal(buildVendorTelHref("+1 (512) 555-0199"), "tel:+15125550199");
  assert.equal(buildVendorTelHref(null), "");
});

test("formatVendorHours renders vendor hours objects safely", () => {
  assert.equal(formatVendorHours({
    mon: "09:00-17:00",
    tue: "09:00-17:00",
    wed: "09:00-17:00",
    thu: "09:00-17:00",
    fri: "09:00-19:00",
    sat: "10:00-14:00",
    sun: "",
  }), "Mon 09:00-17:00 · Tue 09:00-17:00 · Wed 09:00-17:00 · Thu 09:00-17:00 · Fri 09:00-19:00 · Sat 10:00-14:00");
  assert.equal(formatVendorHours("Mon-Sat"), "Mon-Sat");
  assert.equal(formatVendorHours(null), "");
});

test("getItemSpecs returns a dashed TBD spec for advice orders", () => {
  assert.deepEqual(getItemSpecs({
    id: 1,
    advice_requested: true,
    gauge: null,
    tension_lbs_mains: null,
    tension_lbs_crosses: null,
  }), [{ label: "Specs", value: "TBD", sublabel: "at drop-off", pending: true }]);
});

test("getItemSpecs returns tension and gauge tiles for fixed-spec orders", () => {
  assert.deepEqual(getItemSpecs({
    id: 1,
    advice_requested: false,
    gauge: "16L",
    tension_lbs_mains: 52,
    tension_lbs_crosses: 50,
  }), [
    { label: "Tension", value: "52 / 50", sublabel: "lbs", pending: false },
    { label: "Gauge", value: "16L", sublabel: "", pending: false },
  ]);
});

test("getItemSpecs returns no racket specs for custom sale items", () => {
  assert.deepEqual(getItemSpecs({
    id: 2,
    item_type: "custom",
    label: "Balls",
    unit_price_cents: 500,
    item_qty: 2,
  }), []);
});

test("shouldShowAccountPrompt only returns true for login-available account links", () => {
  assert.equal(shouldShowAccountPrompt({ eligible: true, status: "login_available" }), true);
  assert.equal(shouldShowAccountPrompt({ eligible: true, status: "linked" }), false);
  assert.equal(shouldShowAccountPrompt({ eligible: false, status: "hidden" }), false);
});

test("pay-link demo mode is explicit, not implied by local dev", () => {
  assert.equal(isPayLinkDemoMode(""), false);
  assert.equal(isPayLinkDemoMode("?demo=1"), true);
  assert.equal(isPayLinkDemoMode("?demo=0"), false);
});

test("recognizes a paid pay-link summary", () => {
  assert.equal(isRestringingPayLinkPaid({ order: { payment_status: "paid" } }), true);
  assert.equal(isRestringingPayLinkPaid({ order: { payment_status: "unpaid" } }), false);
});

test("pay-link API uses public endpoints with optional auth", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({
      order: {
        id: 42,
        customer_first_name: "Alex",
        masked_phone: "•• 01 23",
        payment_status: "unpaid",
        fulfillment_status: "pending",
        subtotal_cents: 4200,
        discount_label: "Member",
        discount_type: "percent",
        discount_value: 10,
        discount_amount_cents: 420,
        tax_cents: 300,
        total_cents: 4500,
        items: [],
      },
      vendor: { name: "Austin Racket Shop", address: "12 Court St", phone: "+15125550999", hours: "Mon-Sat" },
      account_link: { eligible: true, status: "login_available" },
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;

  try {
    const summary = await getRestringingPayLink("raw-token", "Token abc");
    assert.equal(summary.order.id, 42);
    assert.equal(summary.order.discount_amount_cents, 420);
    assert.equal(calls[0].url.endsWith("/restringing/pay-links/raw-token"), true);
    assert.equal((calls[0].init?.headers as Record<string, string>).Authorization, "Token abc");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("checkout API returns client secret and connected account id", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({
      client_secret: "pi_123_secret",
      stripe_account_id: "acct_vendor",
    }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;

  try {
    const checkout = await createRestringingPayLinkCheckout("raw-token", "Token abc", {
      paymentMethodId: "pm_saved",
    });
    assert.deepEqual(checkout, { client_secret: "pi_123_secret", stripe_account_id: "acct_vendor" });
    assert.equal(calls[0].url.endsWith("/restringing/pay-links/raw-token/checkout"), true);
    assert.equal(calls[0].init?.method, "POST");
    assert.equal((calls[0].init?.headers as Record<string, string>).Authorization, "Token abc");
    assert.equal(calls[0].init?.body, JSON.stringify({ payment_method_id: "pm_saved" }));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("discount code calls post the trimmed code and delete it again", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify({ order: { id: 42, total_cents: 4185 } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const applied = await applyRestringingPayLinkDiscountCode("raw-token", "  CLUB10 ");
    assert.equal(applied.order.total_cents, 4185);
    assert.equal(calls[0].url.endsWith("/restringing/pay-links/raw-token/discount"), true);
    assert.equal(calls[0].init?.method, "POST");
    assert.equal(calls[0].init?.body, JSON.stringify({ code: "CLUB10" }));

    await removeRestringingPayLinkDiscountCode("raw-token");
    assert.equal(calls[1].url.endsWith("/restringing/pay-links/raw-token/discount"), true);
    assert.equal(calls[1].init?.method, "DELETE");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("payLinkDiscountErrorMessage turns API codes into player copy", () => {
  assert.equal(
    payLinkDiscountErrorMessage({ data: { detail: "discount_code_invalid" } }),
    "That code isn't valid for this shop.",
  );
  assert.equal(
    payLinkDiscountErrorMessage({ data: { detail: "discount_already_applied" } }),
    "This order already has a discount.",
  );
  assert.equal(
    payLinkDiscountErrorMessage(new Error("network")),
    "The discount could not be updated. Try again.",
  );
});

test("addOnQuantity counts the add-on's cans on the order, and 0 when there are none", () => {
  const summary = {
    order: {
      items: [
        { id: 7, item_type: "restring" as const, item_qty: 1 },
        { id: 8, item_type: "custom" as const, item_qty: 2, add_on_offer_id: 11 },
      ],
    },
  } as unknown as Parameters<typeof addOnQuantity>[0];
  assert.equal(addOnQuantity(summary, 11), 2);
  assert.equal(addOnQuantity(summary, 12), 0);
});

test("payLinkAddOnErrorMessage names an ended offer, and falls back for anything else", () => {
  assert.equal(payLinkAddOnErrorMessage({ data: { detail: "add_on_offer_not_found" } }), "That offer has just ended.");
  assert.equal(payLinkAddOnErrorMessage(new Error("network")), "Your order could not be updated. Try again.");
});

test("payLinkCostLines splits the restrings into stringing and string, then lists other items", () => {
  assert.deepEqual(
    payLinkCostLines([
      { id: 1, item_type: "restring", unit_price_cents: 5499, taxable_unit_cents: 2500, item_qty: 1 },
      { id: 2, item_type: "restring", unit_price_cents: 4999, taxable_unit_cents: 2000, item_qty: 1 },
      { id: 3, item_type: "custom", label: "Dunlop ATP (can)", add_on_offer_id: 7, unit_price_cents: 399, taxable_unit_cents: 399, item_qty: 2 },
    ]),
    [
      { label: "Stringing × 2", cents: 5998 },
      { label: "Strings × 2", cents: 4500 },
      { label: "Dunlop ATP (can) × 2", cents: 798 },
    ],
  );
  // Own string: labor only. One racket: no "× 1".
  assert.deepEqual(
    payLinkCostLines([{ id: 1, item_type: "restring", unit_price_cents: 2999, taxable_unit_cents: 0, item_qty: 1 }]),
    [{ label: "Stringing", cents: 2999 }],
  );
  // An older API without the split: no lines rather than a guess.
  assert.deepEqual(payLinkCostLines([{ id: 1, item_type: "restring", unit_price_cents: 4999, item_qty: 1 }]), []);
});

const walletOrder = (overrides = {}) => ({
  id: 42,
  customer_first_name: "Sam",
  masked_phone: null,
  payment_status: "unpaid",
  fulfillment_status: "pending",
  subtotal_cents: 4800,
  tax_cents: 456,
  total_cents: 5256,
  wallet_points_used: 0,
  wallet_points_cents: 0,
  wallet_credit_cents: 0,
  items: [],
  wallet: {
    loyalty_enabled: true,
    points: 253,
    redeemable_points: 200,
    redeem_block_points: 100,
    redeem_block_cents: 500,
    points_to_next_reward: 47,
    credit_cents: 8400,
  },
  ...overrides,
});

test("pay link wallet: what the player can use, counting what's already on the order", () => {
  assert.equal(payLinkWalletOptions(walletOrder({ wallet: null })), null);
  assert.deepEqual(payLinkWalletOptions(walletOrder()), {
    fullTotalCents: 5256,
    pointsOn: 0,
    creditOn: 0,
    availablePoints: 200,
    availableCredit: 8400,
    blockPoints: 100,
    blockCents: 500,
    maxPoints: 200,
  });
  // 100 points and $10 of credit already on it: $37.56 left to pay.
  const applied = payLinkWalletOptions(walletOrder({
    total_cents: 3756,
    wallet_points_used: 100,
    wallet_points_cents: 500,
    wallet_credit_cents: 1000,
    wallet: { ...walletOrder().wallet, redeemable_points: 100, credit_cents: 7400 },
  }));
  assert.equal(applied?.fullTotalCents, 5256);
  assert.equal(applied?.availablePoints, 200);
  assert.equal(applied?.availableCredit, 8400);
  // A $12 order fits two $5 blocks at most.
  assert.equal(payLinkWalletOptions(walletOrder({ total_cents: 1200, wallet: { ...walletOrder().wallet, redeemable_points: 500 } }))?.maxPoints, 200);
});

test("pay link wallet: credit takes what's left after points; covering it all needs a confirm", () => {
  const options = payLinkWalletOptions(walletOrder());
  assert.ok(options);
  assert.deepEqual(planPayLinkWallet(options, { points: 100, useCredit: false }), {
    points: 100, pointsCents: 500, creditCents: 0, coversAll: false,
  });
  assert.deepEqual(planPayLinkWallet(options, { points: 100, useCredit: true }), {
    points: 100, pointsCents: 500, creditCents: 4756, coversAll: true,
  });
  // Never more points than fit.
  assert.equal(planPayLinkWallet(options, { points: 900, useCredit: false }).points, 200);

  const littleCredit = payLinkWalletOptions(walletOrder({ wallet: { ...walletOrder().wallet, credit_cents: 1000 } }));
  assert.ok(littleCredit);
  assert.deepEqual(planPayLinkWallet(littleCredit, { points: 0, useCredit: true }), {
    points: 0, pointsCents: 0, creditCents: 1000, coversAll: false,
  });
});

test("pay link wallet: API refusals become sentences", () => {
  assert.equal(
    payLinkWalletErrorMessage({ data: { detail: "payment_in_progress" } }),
    "A payment is already going through. Try again in a minute.",
  );
  assert.equal(payLinkWalletErrorMessage(new Error("x")), "Your points and credit could not be updated. Try again.");
});

test("pay link: the points the order will earn", () => {
  assert.equal(payLinkPointsToEarnLine({ points_to_earn: 48 }), "You'll earn 48 points when you collect it.");
  assert.equal(payLinkPointsToEarnLine({ points_to_earn: 1 }), "You'll earn 1 point when you collect it.");
  assert.equal(payLinkPointsToEarnLine({ points_to_earn: 0 }), null);
  assert.equal(payLinkPointsToEarnLine({}), null);
});
