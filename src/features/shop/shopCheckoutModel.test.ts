import test from "node:test";
import assert from "node:assert/strict";
import type { ShopStringOption } from "../../api/shop";
import {
  NO_STRING,
  amountDueCents,
  checkoutErrorText,
  checkoutItems,
  expressElementsOptions,
  expressPayState,
  choiceComplete,
  chooseString,
  clampTension,
  payLabel,
  pointsSwitch,
  pointsSwitchLabel,
  sellerTrustLine,
  sellerTrustParts,
  stringLabel,
  stringOptions,
  summaryRows,
  tensionRange,
  walletReturnUrl,
  type ShopQuote,
} from "./shopCheckoutModel";

const hyperG: ShopStringOption = {
  id: 7,
  brand: "Solinco",
  name: "Hyper-G",
  category: "poly",
  category_label: "Poly",
  material: "Polyester",
  feel_group: "firm",
  short_description: null,
  gauges: ["17"],
  price_cents: 1800,
  tension_default_lbs: 52,
  tension_min_lbs: 45,
  tension_max_lbs: 58,
};
const synGut: ShopStringOption = { ...hyperG, id: 9, brand: "Prince", name: "Synthetic Gut", gauges: ["16", "17"], price_cents: 900, tension_default_lbs: null, tension_min_lbs: null, tension_max_lbs: null };

test("strings: only the product's list; picking one takes its gauge and recommended tension", () => {
  assert.deepEqual(stringOptions(null), []);
  assert.deepEqual(stringOptions({ strings: [hyperG] }).map((s) => s.id), [7]);
  assert.deepEqual(chooseString(hyperG), { stringId: 7, gauge: "17", tensionLbs: 52 });
  // No recommendation: 52 lbs inside 40–70.
  assert.deepEqual(chooseString(synGut), { stringId: 9, gauge: "16", tensionLbs: 52 });
  assert.equal(stringLabel(hyperG, chooseString(hyperG)), "Solinco Hyper-G 17 at 52 lbs");
});

test("tension stays inside the string's range and 40–70", () => {
  assert.deepEqual(tensionRange(hyperG), { min: 45, max: 58, start: 52 });
  assert.deepEqual(tensionRange(synGut), { min: 40, max: 70, start: 52 });
  assert.deepEqual(tensionRange({ ...hyperG, tension_min_lbs: 30, tension_max_lbs: 80, tension_default_lbs: 90 }), { min: 40, max: 70, start: 70 });
  assert.equal(clampTension(44, { min: 45, max: 58 }), 45);
  assert.equal(clampTension(61, { min: 45, max: 58 }), 58);
});

test("complete once a string (and a gauge, when there are several) is chosen", () => {
  const options = [hyperG, synGut];
  assert.equal(choiceComplete(options, NO_STRING), false);
  assert.equal(choiceComplete(options, chooseString(hyperG)), true);
  assert.equal(choiceComplete(options, { stringId: 9, gauge: null, tensionLbs: 52 }), false);
  assert.equal(choiceComplete(options, { stringId: 99, gauge: "17", tensionLbs: 52 }), false);
});

test("the request: one strung racket in ttp-api #529's shape", () => {
  assert.deepEqual(checkoutItems({ racket_product_id: 12 }, "4 3/8", chooseString(hyperG)), [
    { item_type: "racket", racket_product_id: 12, grip_size: "4 3/8", item_qty: 1, string: { string_id: 7, gauge: "17", tension_lbs: 52 } },
  ]);
  assert.deepEqual(checkoutItems({ racket_product_id: 12 }, "4 1/4", { stringId: 7, gauge: null, tensionLbs: null })[0].string, { string_id: 7 });
});

// PR #529's worked example: racket $239.99 + Hyper-G $18.00, labor free, 9.5% tax.
const quote: ShopQuote = {
  wallet: { points: 192, redeemable_points: 192, redeem_block_points: 100, redeem_block_cents: 500, loyalty_enabled: true },
  pricing: { subtotal_cents: 25799, tax_cents: 2451, total_cents: 28250, wallet_points_used: 0, wallet_points_cents: 0, amount_due_cents: 28250, points_to_earn: 257 },
  items: [
    { item_type: "racket", label: "Solinco Blackout V2 285", unit_price_cents: 23999, item_qty: 1 },
    { item_type: "restring", labor_waived: true, unit_price_cents: 1800, taxable_unit_cents: 1800, item_qty: 1, string: { id: 7, name: "Solinco Hyper-G", gauge: "17", tension_lbs: 52 } },
  ],
};

test("the summary and Pay come from the quote", () => {
  assert.deepEqual(summaryRows(quote, "Blackout V2").map((row) => [row.label, row.value]), [
    ["Solinco Blackout V2 285", "$239.99"],
    ["String · Solinco Hyper-G", "$18.00"],
    ["Stringing labor", "Free"],
    ["Tax", "$24.51"],
    ["Total", "$282.50"],
  ]);
  assert.equal(payLabel(quote), "Pay $282.50");
  assert.equal(payLabel(null), "Pay");
});

test("points used show as a line and come off what's paid", () => {
  const withPoints: ShopQuote = { ...quote, pricing: { ...quote.pricing, wallet_points_used: 100, wallet_points_cents: 500, amount_due_cents: 27750 } };
  const rows = summaryRows(withPoints, "Blackout V2");
  assert.deepEqual(rows.find((row) => row.kind === "discount"), { label: "Points (100)", value: "−$5.00", kind: "discount" });
  assert.equal(amountDueCents(withPoints), 27750);
  assert.equal(payLabel(withPoints), "Pay $277.50");
  assert.equal(payLabel({ ...quote, pricing: { ...quote.pricing, amount_due_cents: 0 } }), "Place order · paid with points");
});

test("the points switch uses every whole reward that fits", () => {
  assert.deepEqual(pointsSwitch(quote.wallet, 28250), { points: 100, cents: 500 });
  assert.deepEqual(pointsSwitch({ ...quote.wallet, redeemable_points: 450 }, 28250), { points: 400, cents: 2000 });
  assert.deepEqual(pointsSwitch({ ...quote.wallet, redeemable_points: 450 }, 1200), { points: 200, cents: 1000 });
  assert.equal(pointsSwitch({ ...quote.wallet, redeemable_points: 99 }, 28250), null);
  assert.equal(pointsSwitch({ ...quote.wallet, loyalty_enabled: false }, 28250), null);
  assert.equal(pointsSwitch(null, 28250), null);
  assert.equal(pointsSwitchLabel({ points: 100, cents: 500 }), "Use 100 points · $5.00 off");
});

test("seller line: the policy segment only when the shop has one", () => {
  const policy = "Unused rackets can be exchanged within 14 days with receipt. Strung rackets are final sale once strung.";
  assert.equal(
    sellerTrustLine({ name: "The Tennis Garage", exchange_policy: policy }),
    "Sold by The Tennis Garage · Unused rackets can be exchanged within 14 days with receipt. Strung rackets are final sale once strung · Questions? Text the shop.",
  );
  assert.equal(sellerTrustLine({ name: "The Tennis Garage", exchange_policy: null }), "Sold by The Tennis Garage · Questions? Text the shop.");
  assert.deepEqual(sellerTrustParts({ name: "The Tennis Garage", exchange_policy: "  " }), ["Sold by The Tennis Garage", "Questions? Text the shop"]);
});

test("API error codes in plain words", () => {
  const err = (detail: string, status = 400) => ({ status, data: { detail } });
  assert.equal(checkoutErrorText(err("string_required")), "Choose a string for your racket.");
  assert.equal(checkoutErrorText(err("string_not_available")), "That string isn't available any more. Choose another.");
  assert.equal(checkoutErrorText(err("invalid_tension_lbs")), "Choose a tension between 40 and 70 lbs.");
  assert.equal(checkoutErrorText(err("racket_grip_size_unavailable")), "That grip size just sold out. Choose another.");
  assert.equal(checkoutErrorText(err("something_new", 500)), "Something went wrong. Try again.");
  assert.equal(checkoutErrorText(new Error("Failed to fetch")), "Check your connection and try again.");
});

test("the drawer's state lives in the link next to ?w=&g=", async () => {
  const { parseDrawerState, writeDrawerState, resolveChoice } = await import("./shopCheckoutModel");
  const params = new URLSearchParams("w=12&g=4+3%2F8");
  const open = writeDrawerState(params, { open: true, choice: { stringId: 7, gauge: "17", tensionLbs: 54 } });
  assert.equal(open.toString(), "w=12&g=4+3%2F8&buy=1&s=7&ga=17&t=54");
  assert.deepEqual(parseDrawerState(open), { open: true, choice: { stringId: 7, gauge: "17", tensionLbs: 54 } });
  assert.equal(writeDrawerState(open, { open: false, choice: NO_STRING }).toString(), "w=12&g=4+3%2F8");
  // Closing keeps the player's choice, so reopening doesn't fall back to the preselect.
  assert.equal(writeDrawerState(open, { open: false, choice: { stringId: 7, gauge: "17", tensionLbs: 54 } }).toString(), "w=12&g=4+3%2F8&s=7&ga=17&t=54");
  assert.deepEqual(parseDrawerState("buy=1&s=abc&t=99").choice, { stringId: null, gauge: null, tensionLbs: null });
  // Checked against what's on offer: an unknown string → none; a gauge it doesn't come in → its first.
  assert.deepEqual(resolveChoice([hyperG, synGut], { stringId: 3, gauge: null, tensionLbs: 50 }), NO_STRING);
  assert.deepEqual(resolveChoice([hyperG, synGut], { stringId: 9, gauge: "15", tensionLbs: null }), { stringId: 9, gauge: "16", tensionLbs: 52 });
  assert.deepEqual(resolveChoice([hyperG], { stringId: 7, gauge: "17", tensionLbs: 66 }), { stringId: 7, gauge: "17", tensionLbs: 58 });
});

// ---- Unstrung (ttp-api #532) ----

test("Unstrung is offered only when the API says unstrung_available", async () => {
  const { unstrungAvailable, choosePrompt } = await import("./shopCheckoutModel");
  assert.equal(unstrungAvailable({ unstrung_available: true }), true);
  // An older API sends no flag: no Unstrung choice.
  assert.equal(unstrungAvailable({}), false);
  assert.equal(unstrungAvailable({ unstrung_available: false }), false);
  assert.equal(unstrungAvailable(null), false);
  assert.equal(choosePrompt(true), "Choose a string or Unstrung");
  assert.equal(choosePrompt(false), "Choose a string");
});

test("Unstrung is a complete choice with no gauge or tension, only where it's offered", async () => {
  const { UNSTRUNG, UNSTRUNG_OPTION, choiceHeadline } = await import("./shopCheckoutModel");
  assert.equal(choiceComplete([hyperG, synGut], UNSTRUNG, true), true);
  assert.equal(choiceComplete([], UNSTRUNG, true), true);
  assert.equal(choiceComplete([hyperG], UNSTRUNG, false), false);
  assert.equal(choiceComplete([hyperG], UNSTRUNG), false);
  assert.deepEqual(UNSTRUNG_OPTION, { label: "Unstrung", sublabel: "No string, no stringing — just the racket" });
  assert.equal(choiceHeadline(null, UNSTRUNG), "Unstrung");
  assert.equal(choiceHeadline(hyperG, chooseString(hyperG)), "strung Solinco Hyper-G 17 at 52 lbs");
  assert.equal(choiceHeadline(null, NO_STRING), null);
});

test("the request for Unstrung: the racket with unstrung: true and no string", async () => {
  const { UNSTRUNG } = await import("./shopCheckoutModel");
  const items = checkoutItems({ racket_product_id: 12 }, "4 3/8", UNSTRUNG);
  assert.deepEqual(items, [{ item_type: "racket", racket_product_id: 12, grip_size: "4 3/8", item_qty: 1, unstrung: true }]);
  assert.equal("string" in items[0], false);
  // A string choice never carries unstrung (the API refuses unstrung_with_string).
  assert.equal("unstrung" in checkoutItems({ racket_product_id: 12 }, "4 3/8", chooseString(hyperG))[0], false);
});

// ttp-api #532's example: racket $239.99 + 9.5% tax $22.80 = $262.79; no string, no labor.
const unstrungQuote: ShopQuote = {
  wallet: { points: 0, redeemable_points: 0, redeem_block_points: 100, redeem_block_cents: 500, loyalty_enabled: true },
  pricing: { subtotal_cents: 23999, tax_cents: 2280, total_cents: 26279, wallet_points_used: 0, wallet_points_cents: 0, amount_due_cents: 26279, points_to_earn: 239 },
  items: [{ item_type: "racket", label: "Solinco Blackout V2 285", unit_price_cents: 23999, item_qty: 1 }],
};

test("an unstrung summary is the racket, tax and total; Pay is $262.79", () => {
  assert.deepEqual(summaryRows(unstrungQuote, "Blackout V2").map((row) => [row.label, row.value]), [
    ["Solinco Blackout V2 285", "$239.99"],
    ["Tax", "$22.80"],
    ["Total", "$262.79"],
  ]);
  assert.equal(payLabel(unstrungQuote), "Pay $262.79");
});

test("before sign-in: Unstrung shows the racket only; a string shows the string and free labor", async () => {
  const { UNSTRUNG, previewRows } = await import("./shopCheckoutModel");
  assert.deepEqual(previewRows("Blackout V2 · 285 g", 23999, null, UNSTRUNG), [{ label: "Blackout V2 · 285 g", value: "$239.99" }]);
  assert.deepEqual(previewRows("Blackout V2 · 285 g", 23999, hyperG, chooseString(hyperG)).map((row) => [row.label, row.value]), [
    ["Blackout V2 · 285 g", "$239.99"],
    ["String · Solinco Hyper-G", "$18.00"],
    ["Stringing labor", "Free"],
  ]);
  assert.deepEqual(previewRows("Blackout V2 · 285 g", 23999, null, NO_STRING).map((row) => row.label), ["Blackout V2 · 285 g", "Stringing labor"]);
});

test("the ready line shows the API's label as it is, then the text promise", async () => {
  const { readyLine } = await import("./shopCheckoutModel");
  assert.equal(readyLine("Ready tomorrow"), "Ready tomorrow · we'll text you when it's ready");
  assert.equal(readyLine("Ready to collect now"), "Ready to collect now · we'll text you when it's ready");
  assert.equal(readyLine("ready in about 3 days"), "Ready in about 3 days · we'll text you when it's ready");
  assert.equal(readyLine(null), null);
  assert.equal(readyLine("  "), null);
});

test("Unstrung in the link: s=unstrung, no gauge or tension; dropped where it isn't offered", async () => {
  const { UNSTRUNG, parseDrawerState, writeDrawerState, resolveChoice } = await import("./shopCheckoutModel");
  const params = new URLSearchParams("w=12&g=4+3%2F8&buy=1&s=7&ga=17&t=54");
  const open = writeDrawerState(params, { open: true, choice: UNSTRUNG });
  assert.equal(open.toString(), "w=12&g=4+3%2F8&buy=1&s=unstrung");
  assert.deepEqual(parseDrawerState(open), { open: true, choice: UNSTRUNG });
  assert.equal(writeDrawerState(open, { open: false, choice: UNSTRUNG }).toString(), "w=12&g=4+3%2F8&s=unstrung");
  assert.deepEqual(resolveChoice([hyperG], UNSTRUNG, true), UNSTRUNG);
  assert.deepEqual(resolveChoice([hyperG], UNSTRUNG, false), NO_STRING);
  assert.equal(checkoutErrorText({ status: 400, data: { detail: "unstrung_with_string" } }), "Choose a string or Unstrung, not both.");
});

// ---- Apple Pay / Google Pay (ttp-api #535's quote.payment) ----

const payable: ShopQuote = { ...quote, payment: { on_behalf_of: "acct_shop123", payment_method_types: ["card", "link"] } };

test("wallet Elements options: the amount due after points, USD, the payment intent's method types and shop account", () => {
  assert.deepEqual(expressElementsOptions(payable), {
    mode: "payment",
    amount: 28250,
    currency: "usd",
    paymentMethodTypes: ["card", "link"],
    onBehalfOf: "acct_shop123",
  });
  // Points come off: the wallet is charged what's left.
  const withPoints: ShopQuote = { ...payable, pricing: { ...payable.pricing, wallet_points_used: 100, wallet_points_cents: 500, amount_due_cents: 27750 } };
  assert.equal(expressElementsOptions(withPoints)?.amount, 27750);
  // The shop is the platform: no onBehalfOf at all (not an empty string).
  const platform = expressElementsOptions({ ...payable, payment: { on_behalf_of: null, payment_method_types: ["card", "link"] } });
  assert.equal(platform && "onBehalfOf" in platform, false);
});

test("wallet Elements options: none for an older API, no method types, or nothing to pay", () => {
  assert.equal(expressElementsOptions(null), null);
  assert.equal(expressElementsOptions(quote), null);
  assert.equal(expressElementsOptions({ ...payable, payment: { on_behalf_of: "acct_shop123", payment_method_types: [] } }), null);
  assert.equal(expressElementsOptions({ ...payable, payment: { on_behalf_of: "acct_shop123" } }), null);
  const allPoints: ShopQuote = { ...payable, pricing: { ...payable.pricing, amount_due_cents: 0 } };
  assert.equal(expressElementsOptions(allPoints), null);
});

test("wallet button: shown only signed in, with a complete choice, a payable quote and the card step closed", () => {
  const base = { signedIn: true, quote: payable, complete: true, quoting: false, busy: false, cardStepOpen: false };
  assert.equal(expressPayState(base), "ready");
  assert.equal(expressPayState({ ...base, signedIn: false }), "hidden");
  assert.equal(expressPayState({ ...base, quote: null }), "hidden");
  assert.equal(expressPayState({ ...base, complete: false }), "hidden");
  assert.equal(expressPayState({ ...base, cardStepOpen: true }), "hidden");
  // An older API (no quote.payment) → no button.
  assert.equal(expressPayState({ ...base, quote }), "hidden");
  // Points pay it all → the existing no-card path, no wallet.
  assert.equal(expressPayState({ ...base, quote: { ...payable, pricing: { ...payable.pricing, amount_due_cents: 0 } } }), "hidden");
  // Re-quoting or paying: stays in place, can't be tapped.
  assert.equal(expressPayState({ ...base, quoting: true }), "waiting");
  assert.equal(expressPayState({ ...base, busy: true }), "waiting");
});

test("a wallet payment's bank redirect comes back to the order, like the card step", () => {
  assert.equal(
    walletReturnUrl({ origin: "https://app.thetennisplan.com", pathname: "/", search: "" }, "#/shop/orders/41"),
    "https://app.thetennisplan.com/#/shop/orders/41",
  );
});

// ---- Shop V1 mobile polish ----

test("short address: drops the city, state, zip and country, then adds the neighbourhood", async () => {
  const { shortAddress } = await import("./shopCheckoutModel");
  const address = "12625 Westminster Ave, Los Angeles, CA 90066, USA";
  assert.equal(shortAddress(address, "Mar Vista"), "12625 Westminster Ave, Mar Vista");
  assert.equal(shortAddress(address, null), "12625 Westminster Ave");
  assert.equal(shortAddress("12625 Westminster Ave, Los Angeles, CA 90066", "Mar Vista"), "12625 Westminster Ave, Mar Vista");
  assert.equal(shortAddress("12625 Westminster Ave, Los Angeles, CA 90066-1234, United States", ""), "12625 Westminster Ave");
  // Not the usual shape → kept as it is; the neighbourhood isn't repeated.
  assert.equal(shortAddress("Unit 4, Mar Vista Plaza", "Mar Vista Plaza"), "Unit 4, Mar Vista Plaza");
  assert.equal(shortAddress("12625 Westminster Ave", "Mar Vista"), "12625 Westminster Ave, Mar Vista");
  assert.equal(shortAddress(null, "Mar Vista"), "Mar Vista");
  assert.equal(shortAddress("", null), "");
});

test("directions: Apple Maps on iOS, Google Maps elsewhere; lat/lng first, else the address", async () => {
  const { directionsUrl, isAppleMobile } = await import("./shopCheckoutModel");
  const seller = { lat: 34.007728, lng: -118.441236, address: "12625 Westminster Ave, Los Angeles, CA 90066, USA" };
  assert.equal(directionsUrl(seller, true), "https://maps.apple.com/?daddr=34.007728%2C-118.441236");
  assert.equal(directionsUrl(seller, false), "https://www.google.com/maps/dir/?api=1&destination=34.007728%2C-118.441236");
  assert.equal(
    directionsUrl({ ...seller, lat: null }, false),
    "https://www.google.com/maps/dir/?api=1&destination=12625%20Westminster%20Ave%2C%20Los%20Angeles%2C%20CA%2090066%2C%20USA",
  );
  assert.equal(directionsUrl({ lat: null, lng: null, address: null }, true), null);
  assert.equal(isAppleMobile({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }), true);
  assert.equal(isAppleMobile({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 }), true);
  assert.equal(isAppleMobile({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 }), false);
  assert.equal(isAppleMobile({ userAgent: "Mozilla/5.0 (Linux; Android 15)" }), false);
  assert.equal(isAppleMobile(null), false);
});

test("the drawer's ready label: the quote's once quoted, the page's before", async () => {
  const { drawerReadyLabel } = await import("./shopCheckoutModel");
  assert.equal(drawerReadyLabel(null, "Ready tomorrow"), "Ready tomorrow");
  assert.equal(drawerReadyLabel({ ready_estimate: { label: "Ready to collect now", kind: "now" } }, "Ready tomorrow"), "Ready to collect now");
  // The quote says there's no estimate: none, rather than the page's guess.
  assert.equal(drawerReadyLabel({ ready_estimate: null }, "Ready tomorrow"), null);
  // An older API's quote without the field: the page's label.
  assert.equal(drawerReadyLabel({}, "Ready Monday"), "Ready Monday");
});

test("payment footer: wallet, saved card, neither, and the skeleton while Stripe answers", async () => {
  const { footerState } = await import("./shopCheckoutModel");
  const base = { dueCents: 28250, walletOffered: true, wallet: null as boolean | null, hasSavedCard: true };
  assert.equal(footerState(base), "skeleton");
  assert.equal(footerState({ ...base, wallet: true }), "wallet-saved");
  assert.equal(footerState({ ...base, wallet: true, hasSavedCard: false }), "wallet-new");
  assert.equal(footerState({ ...base, wallet: false }), "saved");
  assert.equal(footerState({ ...base, wallet: false, hasSavedCard: false }), "new");
  // No wallet on offer (older API, Stripe not set up): nothing to wait for.
  assert.equal(footerState({ ...base, walletOffered: false }), "saved");
  assert.equal(footerState({ ...base, walletOffered: false, hasSavedCard: false }), "new");
  // Points cover it all: today's no-card path, whatever the wallet.
  assert.equal(footerState({ ...base, dueCents: 0 }), "points");
  assert.equal(footerState({ ...base, dueCents: 0, wallet: true }), "points");
});

test("wallet answer: the first answer sticks; the 1.5 s timeout means no wallet", async () => {
  const { settleWallet, footerState, WALLET_WAIT_MS } = await import("./shopCheckoutModel");
  assert.equal(WALLET_WAIT_MS, 1500);
  assert.equal(settleWallet(null, "available"), true);
  assert.equal(settleWallet(null, "unavailable"), false);
  assert.equal(settleWallet(null, "timeout"), false);
  // Stripe answering after the timeout doesn't move the buttons.
  assert.equal(settleWallet(settleWallet(null, "timeout"), "available"), false);
  assert.equal(settleWallet(true, "timeout"), true);
  const timedOut = settleWallet(null, "timeout");
  assert.equal(footerState({ dueCents: 100, walletOffered: true, wallet: timedOut, hasSavedCard: true }), "saved");
  assert.equal(footerState({ dueCents: 100, walletOffered: true, wallet: timedOut, hasSavedCard: false }), "new");
});

test("card label: brand and last four", async () => {
  const { cardLabel } = await import("./shopCheckoutModel");
  assert.equal(cardLabel({ brand: "visa", last4: "4242" }), "Visa •••• 4242");
  assert.equal(cardLabel({ brand: "amex", last4: "0005" }), "Amex •••• 0005");
  assert.equal(cardLabel({ brand: "link", last4: "" }), "Link");
  assert.equal(cardLabel({ brand: null, last4: "1111" }), "Card •••• 1111");
});

test("summary collapses only when its Total line would be below the visible body", async () => {
  const { shouldCollapseSummary } = await import("./shopCheckoutModel");
  assert.equal(shouldCollapseSummary({ totalBottom: 700, visibleBottom: 640 }), true);
  assert.equal(shouldCollapseSummary({ totalBottom: 600, visibleBottom: 640 }), false);
  assert.equal(shouldCollapseSummary({ totalBottom: 640.5, visibleBottom: 640 }), false);
  assert.equal(shouldCollapseSummary({ totalBottom: Number.NaN, visibleBottom: 640 }), false);
});
