import { test } from "node:test";
import assert from "node:assert/strict";

import {
  FEEL_GROUPS,
  applyLastSetup,
  bookableStrings,
  bookingCheckoutItem,
  bookingPriceCents,
  bookingSummary,
  bookingTaxCents,
  chosenCrosses,
  crossesStrings,
  displayPhone,
  feelGroupTiles,
  lastSetupForRacket,
  lastSetupLabel,
  loadBookingDraft,
  parseTension,
  readyByLabel,
  reviewTotals,
  recommendedChoice,
  recentStrings,
  saveBookingDraft,
  searchStrings,
  startingPoint,
  startFromLink,
  startingTension,
  stepComplete,
  stepTension,
  suggestedTension,
  stringMatchScore,
  stringsInGroup,
  tensionAdvancedByDefault,
  tensionChoices,
  tensionGuide,
  walletBalance,
  tensionLabel,
  tensionNote,
  tensionProblem,
  tierForString,
} from "./bookingModel.js";

const TIERS = [
  { id: 1, string_category: "std_poly", price_cents: 4500, taxable_cents: 1500 },
  { id: 2, string_category: "std_multi", price_cents: 4500, taxable_cents: 1500 },
  { id: 9, string_category: null, price_cents: 2999, taxable_cents: 0 },
];
const HYPER_G = { id: 21, brand: "Solinco", name: "Hyper-G", category: "std_poly", gauges: ["17", "16L"], gauges_stocked: ["17", "16L"], in_stock: true, restring_price_cents: 4398, string_price_cents: 1399 };
const NO_TIER = { id: 22, brand: "Babolat", name: "VS Touch", category: "nat_gut", gauges: ["16"], gauges_stocked: ["16"], in_stock: true, restring_price_cents: 9598, string_price_cents: 6599 };
const OUT = { ...HYPER_G, id: 23, name: "Out", in_stock: false };
const CATALOG = [HYPER_G, NO_TIER, OUT];
const ctx = { tiers: TIERS, catalog: CATALOG };

test("the tier follows the string's category; strings without one, or out of stock, aren't offered", () => {
  assert.equal(tierForString(TIERS, HYPER_G).id, 1);
  assert.equal(tierForString(TIERS, NO_TIER), null);
  assert.deepEqual(bookableStrings(CATALOG, TIERS).map((row) => row.id), [21]);
});

test("tension chips cover the category's range; categories without one get three around 52", () => {
  assert.deepEqual(tensionChoices("std_poly"), { chips: [48, 50, 52], defaultLbs: 50 });
  assert.deepEqual(tensionChoices("std_multi").chips, [52, 54, 56]);
  assert.deepEqual(tensionChoices(null).chips, [50, 52, 54]);
});

test("price: the string's restring price, or the own-string service", () => {
  assert.equal(bookingPriceCents({ stringId: 21, gauge: "17" }, ctx), 4398);
  assert.equal(bookingPriceCents({ ownString: true, ownStringText: "RPM" }, ctx), 2999);
  assert.equal(bookingPriceCents({}, ctx), null);
});

test("the sticky bar's summary builds up as they choose", () => {
  assert.equal(bookingSummary({ racketName: "Pure Aero 98" }, ctx), "Pure Aero 98");
  assert.equal(bookingSummary({ racketName: "Pure Aero 98", stringId: 21, gauge: "17", tensionLbs: 52, tensionMode: "lbs" }, ctx), "Hyper-G 17 · 52 lbs");
  assert.equal(bookingSummary({ ownString: true, tensionMode: "stringer" }, ctx), "Own string · stringer's tension");
});

test("each step knows when it's complete", () => {
  assert.equal(stepComplete("racket", { racketName: " " }, ctx), false);
  assert.equal(stepComplete("racket", { racketName: "Blade 98" }, ctx), true);
  assert.equal(stepComplete("string", { stringId: 21, gauge: "18" }, ctx), false);
  assert.equal(stepComplete("string", { stringId: 21, gauge: "16L" }, ctx), true);
  assert.equal(stepComplete("string", { ownString: true, ownStringText: "" }, ctx), false);
  assert.equal(stepComplete("tension", { tensionMode: "stringer" }, ctx), true);
  assert.equal(stepComplete("review", { racketName: "Blade", stringId: 21, gauge: "17", tensionLbs: 50 }, ctx), true);
});

test("one saved racket starts them on the string; a draft wins", () => {
  assert.deepEqual(startingPoint({ rackets: [{ id: 5, display_name: "Pure Aero 98" }] }), {
    state: { racketId: 5, racketName: "Pure Aero 98" },
    step: 1,
  });
  assert.deepEqual(startingPoint({ rackets: [{ id: 5 }, { id: 6 }] }), { state: {}, step: 0 });
  assert.deepEqual(startingPoint({ draft: { state: { racketName: "x" }, step: 3 }, rackets: [{ id: 5 }] }), {
    state: { racketName: "x" },
    step: 3,
  });
});

test("the checkout item: the string's tier, gauge, tension and the saved racket", () => {
  const item = bookingCheckoutItem({ racketId: 5, racketName: "Pure Aero 98", stringId: 21, gauge: "17", tensionMode: "lbs", tensionLbs: 52 }, ctx);
  assert.equal(item.service_tier_id, 1);
  assert.equal(item.string_id, 21);
  assert.equal(item.gauge, "17");
  assert.equal(item.tension_lbs_mains, 52);
  assert.equal(item.racket_make_model, "Pure Aero 98");
  assert.equal(item.player_racket_id, 5);
  const own = bookingCheckoutItem({ racketName: "Blade", ownString: true, ownStringText: "RPM Blast 17", tensionMode: "stringer" }, ctx);
  assert.equal(own.service_tier_id, 9);
  assert.equal(own.own_string_text, "RPM Blast 17");
  assert.equal(own.tension_lbs_mains, null);
  assert.equal(own.player_racket_id, undefined);
});

test("ready-by date from the turnaround", () => {
  assert.equal(readyByLabel(2, new Date("2026-12-01T18:00:00Z")), "Thu, Dec 3");
  assert.equal(readyByLabel(undefined), null);
});

test("the draft survives a reload for a day, then goes", () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  saveBookingDraft(1, { step: 2, state: { racketName: "Blade" } }, { storage, now: 1000 });
  assert.equal(loadBookingDraft(1, { storage, now: 2000 }).state.racketName, "Blade");
  assert.equal(loadBookingDraft(1, { storage, now: 1000 + 25 * 60 * 60 * 1000 }), null);
});

// ----- "Same as last time" -----

const order = (id, createdAt, items, extra = {}) => ({ id, vendor_id: 1, created_at: createdAt, items, ...extra });
const item = (fields) => ({ item_type: "restring", racket_make_model: "Babolat Pure Aero 98", player_racket_id: 5, string_id: 21, gauge: "17", tension_lbs_mains: "52.0", tension_lbs_crosses: "52.0", ...fields });
const lookup = (orders, extra = {}) => lastSetupForRacket(orders, { vendorId: 1, racketId: 5, racketName: "Babolat Pure Aero 98", tiers: TIERS, catalog: CATALOG, ...extra });

test("same as last time: the newest restring of this racket at this shop, ready to book", () => {
  const setup = lookup([
    order(1, "2026-08-01T10:00:00Z", [item({ gauge: "16L", tension_lbs_mains: "50.0", tension_lbs_crosses: "50.0" })]),
    order(2, "2026-10-01T10:00:00Z", [item({})]),
    order(3, "2026-11-01T10:00:00Z", [item({ player_racket_id: 6, racket_make_model: "Wilson Blade" })]),
    order(4, "2026-11-20T10:00:00Z", [item({ gauge: "16L" })], { cancelled_at: "2026-11-21T10:00:00Z" }),
    order(5, "2026-11-25T10:00:00Z", [item({})], { vendor_id: 2 }),
  ]);
  assert.deepEqual(setup, {
    ownString: false, ownStringText: "", stringId: 21, gauge: "17", hybrid: false, crossesStringId: null, crossesGauge: null,
    tensionMode: "lbs", tensionLbs: 52, tensionCrossesLbs: null, strungAt: "2026-10-01T10:00:00.000Z",
  });
  assert.equal(lastSetupLabel(setup, CATALOG), "Solinco Hyper-G 17 · 52 lbs");
});

test("same as last time keeps split tensions, the stringer's choice and an own string", () => {
  assert.deepEqual(
    [lookup([order(1, "2026-10-01", [item({ tension_lbs_mains: "52", tension_lbs_crosses: "50" })])])].map((setup) => [setup.tensionLbs, setup.tensionCrossesLbs, tensionLabel(setup)]),
    [[52, 50, "52/50 lbs"]],
  );
  const stringer = lookup([order(1, "2026-10-01", [item({ tension_lbs_mains: null, tension_lbs_crosses: null, notes: "Tension: stringer's choice" })])]);
  assert.equal(stringer.tensionMode, "stringer");
  const own = lookup([order(1, "2026-10-01", [item({ string_id: null, gauge: null, own_string_text: "RPM Blast 17" })])]);
  assert.equal(own.ownString, true);
  assert.equal(lastSetupLabel(own, CATALOG), "Your own: RPM Blast 17 · 52 lbs");
});

test("older orders without a saved racket match by name, however it was typed", () => {
  const setup = lookup([order(1, "2026-10-01", [item({ player_racket_id: null, racket_make_model: "babolat pure-aero 98." })])]);
  assert.equal(setup.stringId, 21);
});

test("nothing to offer when it can't be booked again as it was", () => {
  assert.equal(lookup([]), null);
  assert.equal(lookup([order(1, "2026-10-01", [item({ gauge: "18" })])]), null, "gauge not stocked");
  assert.equal(lookup([order(1, "2026-10-01", [item({ string_id: 23 })])]), null, "out of stock");
  assert.equal(lookup([order(1, "2026-10-01", [item({ string_id: 22 })])]), null, "no service for it");
  assert.equal(lookup([order(1, "2026-10-01", [item({ crosses_string_id: 21, crosses_gauge: "17" })])]), null, "hybrid with itself");
  assert.equal(lookup([order(1, "2026-10-01", [item({ crosses_string_id: 23, crosses_gauge: "17" })])]), null, "hybrid crosses out of stock");
  assert.equal(lookup([order(1, "2026-10-01", [item({ item_type: "racket" })])]), null, "a racket sale");
});

test("applying it fills the string and tension and keeps the racket", () => {
  const setup = lookup([order(1, "2026-10-01", [item({ tension_lbs_mains: "52", tension_lbs_crosses: "50" })])]);
  const state = applyLastSetup({ racketId: 5, racketName: "Babolat Pure Aero 98", stringId: 99 }, setup);
  assert.deepEqual(
    { racket: state.racketName, string: state.stringId, gauge: state.gauge, mains: state.tensionLbs, crosses: state.tensionCrossesLbs },
    { racket: "Babolat Pure Aero 98", string: 21, gauge: "17", mains: 52, crosses: 50 },
  );
  assert.equal(state.strungAt, undefined);
  const checkout = bookingCheckoutItem(state, ctx);
  assert.equal(checkout.tension_lbs_mains, 52);
  assert.equal(checkout.tension_lbs_crosses, 50);
  assert.equal(stepComplete("review", state, ctx), true);
});

// ----- Search -----

const S = (id, brand, name, aliases = []) => ({ id, brand, name, search_aliases: aliases });
const SHOP = [
  S(1, "Solinco", "Hyper-G", ["hyper", "hg"]),
  S(2, "Solinco", "Hyper-G Soft", ["hg soft"]),
  S(3, "Babolat", "RPM Blast", ["rpm", "blast"]),
  S(4, "Babolat", "RPM Rough", ["rpm rough"]),
  S(5, "Yonex", "Poly Tour Pro", ["ptp", "poly tour"]),
  S(6, "Luxilon", "Alu Power", ["alu", "alu power", "luxilon"]),
  S(7, "Tecnifibre", "RazorCode", ["razor", "razor code", "technifibre"]),
  S(8, "Head", "MLT - Pink", ["mlt pink", "pink"]),
];
const names = (query) => searchStrings(SHOP, query).map((string) => string.name);

test("search: brand, model, partial, any case, spacing and punctuation ignored", () => {
  assert.deepEqual(names("hyper-g"), ["Hyper-G", "Hyper-G Soft"]);
  assert.deepEqual(names("HYPERG"), ["Hyper-G", "Hyper-G Soft"]);
  assert.deepEqual(names("hyper g so"), ["Hyper-G Soft"]);
  assert.deepEqual(names("solinco"), ["Hyper-G", "Hyper-G Soft"]);
  assert.deepEqual(names("Babolat rpm"), ["RPM Blast", "RPM Rough"]);
  assert.deepEqual(names("rpm b"), ["RPM Blast"]);
  assert.deepEqual(names("mlt pink"), ["MLT - Pink"]);
  assert.deepEqual(names("razorc"), ["RazorCode"]);
});

test("search: aliases find strings by their short names and old spellings", () => {
  assert.deepEqual(names("ptp"), ["Poly Tour Pro"]);
  assert.deepEqual(names("hg"), ["Hyper-G", "Hyper-G Soft"]);
  assert.deepEqual(names("technifibre"), ["RazorCode"]);
  assert.deepEqual(names("alu"), ["Alu Power"]);
});

test("search: the name match ranks above a brand-only or alias match; nothing typed finds nothing", () => {
  assert.ok(stringMatchScore(SHOP[0], "hyper") > stringMatchScore(SHOP[0], "hg"));
  assert.deepEqual(names("   "), []);
  assert.deepEqual(names("zzz"), []);
});

test("recent strings: up to three they've had here, newest first, still bookable", () => {
  const orders = [
    { id: 1, vendor_id: 1, created_at: "2026-06-01", items: [{ string_id: 5 }] },
    { id: 2, vendor_id: 1, created_at: "2026-09-01", items: [{ string_id: 1 }, { string_id: 3 }] },
    { id: 3, vendor_id: 1, created_at: "2026-10-01", items: [{ string_id: 1 }] },
    { id: 4, vendor_id: 1, created_at: "2026-11-01", items: [{ string_id: 99 }, { string_id: 6, item_type: "racket" }] },
    { id: 5, vendor_id: 2, created_at: "2026-11-15", items: [{ string_id: 7 }] },
    { id: 6, vendor_id: 1, created_at: "2026-11-20", items: [{ string_id: 8 }], cancelled_at: "2026-11-21" },
  ];
  assert.deepEqual(recentStrings(orders, { vendorId: 1, strings: SHOP }).map((string) => string.id), [1, 3, 5]);
  assert.deepEqual(recentStrings([], { vendorId: 1, strings: SHOP }), []);
});

test("the shop's number for the text-us line", () => {
  assert.equal(displayPhone("+13104635004"), "(310) 463-5004");
  assert.equal(displayPhone(null), null);
});

// ----- Pick by feel -----
const FEEL_TIERS = [
  { id: 5, string_category: "std_poly", price_cents: 4499 },
  { id: 6, string_category: "prem_poly", price_cents: 4999 },
  { id: 3, string_category: "std_multi", price_cents: 4499 },
];
const F = (id, name, category, feel, cents) => ({
  id, brand: "B", name, category, feel_group: feel, gauges: ["17"], gauges_stocked: ["17"], in_stock: true,
  restring_price_cents: cents, string_price_cents: cents - 2999,
});
const FEEL_CATALOG = [
  F(1, "Hyper-G", "std_poly", "spin", 4398),
  F(2, "RPM Blast", "prem_poly", "spin", 5198),
  F(3, "Tour Bite", "std_poly", "spin", 4398),
  F(4, "Alu Power", "prem_poly", "control", 5198),
  F(5, "MLT", "std_multi", "comfort", 4498),
  F(6, "Vanquish", "std_multi", "comfort", 4298),
  F(7, "Ungrouped", "std_poly", null, 4398),
];
const feelCtx = { tiers: FEEL_TIERS, catalog: FEEL_CATALOG };

test("pick by feel: each group with strings, its count and its lowest price; empty groups left out", () => {
  assert.deepEqual(FEEL_GROUPS.map((group) => group.title), ["Spin and bite", "Control and feel", "Comfort", "Premium feel"]);
  assert.deepEqual(feelGroupTiles(FEEL_CATALOG, feelCtx).map(({ key, count, fromCents }) => [key, count, fromCents]), [
    ["spin", 3, 4398],
    ["control", 1, 5198],
    ["comfort", 2, 4298],
  ]);
});

test("a group's strings, cheapest first then by name; ungrouped strings in none", () => {
  assert.deepEqual(stringsInGroup(FEEL_CATALOG, "spin", feelCtx).map((row) => row.name), ["Hyper-G", "Tour Bite", "RPM Blast"]);
  assert.deepEqual(stringsInGroup(FEEL_CATALOG, "premium", feelCtx), []);
});

test("the quiz's pick as choices: the string and its suggested tension, if bookable here", () => {
  const choice = recommendedChoice({ string: { id: 1 }, tension_lbs: 52, reasons: ["Spin for big hitters."] }, feelCtx);
  assert.deepEqual([choice.string.name, choice.gauges, choice.tensionLbs, choice.reasons], ["Hyper-G", ["17"], 52, ["Spin for big hitters."]]);
  assert.equal(recommendedChoice({ string: { id: 1 }, tension_lbs: 61 }, feelCtx).tensionLbs, 50, "outside the range: the default");
  assert.equal(recommendedChoice({ string: { id: 99 } }, feelCtx), null);
});

// ----- Tension -----
test("typed tension: 40 to 70 lbs, to the nearest half pound", () => {
  assert.equal(parseTension("52"), 52);
  assert.equal(parseTension(" 52.5 lbs"), 52.5);
  assert.equal(parseTension("51.7"), 51.5);
  assert.equal(parseTension(56), 56);
  assert.equal(parseTension("39"), null);
  assert.equal(parseTension("71"), null);
  assert.equal(parseTension("abc"), null);
  assert.equal(parseTension(""), null);
  assert.equal(tensionProblem("75"), "Enter a tension from 40 to 70 lbs.");
  assert.equal(tensionProblem(""), null);
  assert.equal(tensionProblem("55"), null);
});

test("the order sends exactly the tension chosen, even outside the string's suggested range", () => {
  const typed = bookingCheckoutItem({ racketName: "Blade", stringId: 21, gauge: "17", tensionMode: "lbs", tensionLbs: "56", tensionCrossesLbs: "54.5" }, ctx);
  assert.deepEqual([typed.tension_lbs_mains, typed.tension_lbs_crosses], [56, 54.5]);
  const same = bookingCheckoutItem({ racketName: "Blade", stringId: 21, gauge: "17", tensionMode: "lbs", tensionLbs: 50 }, ctx);
  assert.deepEqual([same.tension_lbs_mains, same.tension_lbs_crosses], [50, 50]);
  const stringer = bookingCheckoutItem({ racketName: "Blade", stringId: 21, gauge: "17", tensionMode: "stringer", tensionLbs: 50 }, ctx);
  assert.deepEqual([stringer.tension_lbs_mains, stringer.tension_lbs_crosses], [null, null]);
});

test("the tension step is complete only with a usable tension (and crosses, if given)", () => {
  assert.equal(stepComplete("tension", { tensionMode: "lbs", tensionLbs: "80" }, ctx), false);
  assert.equal(stepComplete("tension", { tensionMode: "lbs", tensionLbs: "55", tensionCrossesLbs: "x" }, ctx), false);
  assert.equal(stepComplete("tension", { tensionMode: "lbs", tensionLbs: "55", tensionCrossesLbs: "53" }, ctx), true);
});

test("advanced opens by itself for a hybrid, a split, or a tension the chips don't offer", () => {
  const chips = [48, 50, 52];
  assert.equal(tensionAdvancedByDefault({ tensionMode: "lbs", tensionLbs: 50 }, chips), false);
  assert.equal(tensionAdvancedByDefault({ tensionMode: "lbs", tensionLbs: 56 }, chips), true);
  assert.equal(tensionAdvancedByDefault({ tensionMode: "lbs", tensionLbs: 50, tensionCrossesLbs: 48 }, chips), true);
  assert.equal(tensionAdvancedByDefault({ crossesStringId: 3, tensionMode: "lbs", tensionLbs: 50 }, chips), true);
  assert.equal(tensionAdvancedByDefault({ tensionMode: "stringer" }, chips), false);
});

test("the bar leaves out a tension that can't be booked", () => {
  assert.equal(bookingSummary({ stringId: 21, gauge: "17", tensionMode: "lbs", tensionLbs: "75" }, ctx), "Hyper-G 17");
  assert.equal(bookingSummary({ stringId: 21, gauge: "17", tensionMode: "lbs", tensionLbs: "5" }, ctx), "Hyper-G 17");
  assert.equal(bookingSummary({ stringId: 21, gauge: "17", tensionMode: "lbs", tensionLbs: "56", tensionCrossesLbs: "54" }, ctx), "Hyper-G 17 · 56/54 lbs");
});

// ----- Review totals -----
const WALLET = { loyalty_enabled: true, points: 192, redeemable_points: 100, redeem_block_points: 100, redeem_block_cents: 500, credit_cents: 1200 };

test("tax is on the string, not the labour", () => {
  // Hyper-G: $43.98 = $29.99 labour + $13.99 string; 10.25% of $13.99 = $1.43
  assert.equal(bookingTaxCents({ stringId: 21, gauge: "17" }, ctx, 0.1025), 143);
  assert.equal(bookingTaxCents({ ownString: true, ownStringText: "x" }, ctx, 0.1025), 0);
  assert.equal(bookingTaxCents({}, ctx, 0.1025), 0);
});

test("review totals: price plus tax, with the points and credit on offer", () => {
  const totals = reviewTotals({ priceCents: 4398, taxCents: 143, wallet: WALLET });
  assert.equal(totals.totalCents, 4541);
  assert.deepEqual(totals.pointsOffer, { points: 100, cents: 500 });
  assert.equal(totals.creditOffer, 1200);
  assert.equal(totals.dueCents, 4541);
});

test("using points takes $5 off; credit then covers up to what's left", () => {
  assert.equal(reviewTotals({ priceCents: 4398, taxCents: 143, wallet: WALLET, usePoints: true }).dueCents, 4041);
  assert.equal(reviewTotals({ priceCents: 4398, taxCents: 143, wallet: WALLET, useCredit: true }).dueCents, 3341);
  const both = reviewTotals({ priceCents: 4398, taxCents: 143, wallet: WALLET, usePoints: true, useCredit: true });
  assert.deepEqual([both.points, both.pointsCents, both.creditCents, both.dueCents], [100, 500, 1200, 2841]);
  const bigCredit = reviewTotals({ priceCents: 2999, taxCents: 0, wallet: { ...WALLET, credit_cents: 9000 }, useCredit: true });
  assert.deepEqual([bigCredit.creditCents, bigCredit.dueCents], [2999, 0]);
});

test("nothing on offer: no wallet, nothing redeemable, or an order smaller than a reward", () => {
  assert.equal(reviewTotals({ priceCents: 4398, taxCents: 143, wallet: null }).pointsOffer, null);
  const notYet = reviewTotals({ priceCents: 4398, taxCents: 143, wallet: { ...WALLET, redeemable_points: 0, credit_cents: 0 }, usePoints: true, useCredit: true });
  assert.deepEqual([notYet.pointsOffer, notYet.creditOffer, notYet.dueCents], [null, null, 4541]);
  assert.equal(reviewTotals({ priceCents: 400, taxCents: 0, wallet: WALLET }).pointsOffer, null);
});

// ----- Hybrids -----
// Hyper-G: $43.98 = $29.99 labour + $13.99 string. A multi to cross it with:
const MLT = { id: 24, brand: "Head", name: "MLT", category: "std_multi", gauges: ["16"], gauges_stocked: ["16"], in_stock: true, restring_price_cents: 4498, string_price_cents: 1499 };
const HYB = [HYPER_G, NO_TIER, OUT, MLT];
const hctx = { tiers: TIERS, catalog: HYB };
const hybrid = { racketId: 5, racketName: "Pure Aero", stringId: 21, gauge: "17", hybrid: true, crossesStringId: 24, crossesGauge: "16", tensionMode: "lbs", tensionLbs: 52, tensionCrossesLbs: 54 };

test("hybrid price: labour plus half of each string, rounded once; tax on the strings", () => {
  // $29.99 + round(($13.99 + $14.99) / 2) = $29.99 + $14.49 = $44.48
  assert.equal(bookingPriceCents(hybrid, hctx), 4448);
  assert.equal(bookingTaxCents(hybrid, hctx, 0.1025), Math.round(1449 * 0.1025));
  const totals = reviewTotals({ priceCents: bookingPriceCents(hybrid, hctx), taxCents: bookingTaxCents(hybrid, hctx, 0.1025), wallet: WALLET, usePoints: true });
  assert.deepEqual([totals.totalCents, totals.dueCents], [4448 + 149, 4448 + 149 - 500]);
});

test("hybrid choices: crosses can be any stocked, priced string but the mains", () => {
  assert.deepEqual(crossesStrings(HYB, 21).map((row) => row.id), [22, 24]);
  const set = { id: 30, brand: "Babolat", name: "VS Touch / RPM Hybrid", category: "gut_poly", gauges: ["16L"], gauges_stocked: ["16L"], in_stock: true, string_price_cents: 4999 };
  assert.deepEqual(crossesStrings([...HYB, set], 21).map((row) => row.id), [22, 24], "a ready-made hybrid set isn't a crosses string");
  assert.equal(chosenCrosses({ ...hybrid, hybrid: false }, HYB), null, "switched off: no crosses");
  assert.equal(chosenCrosses(hybrid, HYB).name, "MLT");
});

test("hybrid summary, completeness and order", () => {
  assert.equal(bookingSummary(hybrid, hctx), "Hyper-G 17 / MLT 16 · 52/54 lbs");
  assert.equal(stepComplete("string", { ...hybrid, crossesStringId: null }, hctx), false);
  assert.equal(stepComplete("string", { ...hybrid, crossesGauge: "17" }, hctx), false);
  assert.equal(stepComplete("string", hybrid, hctx), true);
  const item = bookingCheckoutItem(hybrid, hctx);
  assert.deepEqual(
    [item.service_tier_id, item.string_id, item.gauge, item.crosses_string_id, item.crosses_gauge, item.tension_lbs_mains, item.tension_lbs_crosses],
    [1, 21, "17", 24, "16", 52, 54],
  );
  assert.equal(bookingCheckoutItem({ ...hybrid, hybrid: false }, hctx).crosses_string_id, undefined);
});

test("same as last time brings back a hybrid when both strings can be booked", () => {
  const setup = lastSetupForRacket(
    [order(1, "2026-10-01", [item({ crosses_string_id: 24, crosses_gauge: "16", tension_lbs_mains: "52", tension_lbs_crosses: "54" })])],
    { vendorId: 1, racketId: 5, racketName: "Babolat Pure Aero 98", tiers: TIERS, catalog: HYB },
  );
  assert.deepEqual([setup.hybrid, setup.crossesStringId, setup.crossesGauge, setup.tensionCrossesLbs], [true, 24, "16", 54]);
  assert.equal(lastSetupLabel(setup, HYB), "Solinco Hyper-G 17 / Head MLT 16 · 52/54 lbs");
});

// ----- Tension guide and own tension -----
test("the tension guide: the string's range, what tension does, a poly note, and the nudge", () => {
  const poly = tensionGuide("std_poly", "Hyper-G");
  assert.equal(poly.suggested, "Suggested for Hyper-G: 48–52 lbs.");
  assert.match(poly.lower, /softer, with more power and comfort/);
  assert.match(poly.higher, /firmer, with more control/);
  assert.match(poly.poly, /Polyester is usually strung a few pounds lower/);
  assert.equal(tensionGuide("std_multi", "MLT").suggested, "Suggested for MLT: 52–56 lbs.");
  assert.equal(tensionGuide("std_multi").poly, null);
  assert.equal(tensionGuide(null).suggested, "Suggested: 50–54 lbs.");
});

test("their own tension: a typed single tension uses its box, not Advanced", () => {
  const chips = [48, 50, 52];
  assert.equal(tensionAdvancedByDefault({ tensionMode: "lbs", tensionCustom: true, tensionLbs: "56" }, chips), false);
  assert.equal(tensionAdvancedByDefault({ tensionMode: "lbs", tensionCustom: true, tensionLbs: "56", tensionCrossesLbs: "54" }, chips), true);
  const item = bookingCheckoutItem({ racketName: "Blade", stringId: 21, gauge: "17", tensionMode: "lbs", tensionCustom: true, tensionLbs: "56.5" }, ctx);
  assert.deepEqual([item.tension_lbs_mains, item.tension_lbs_crosses], [56.5, 56.5]);
});

// ----- Tension stepper -----
test("the − / + buttons move a pound, never past 40 or 70", () => {
  assert.equal(stepTension(50, 1), 51);
  assert.equal(stepTension("52.5", -1), 51.5);
  assert.equal(stepTension(70, 1), 70);
  assert.equal(stepTension(40, -1), 40);
  assert.equal(stepTension("", 1), 53, "nothing usable: from 52");
});

test("a new string starts at the middle of its range, or last time's for the same string", () => {
  const hyper = { id: 21, category: "std_poly" };
  const mlt = { id: 24, category: "std_multi" };
  assert.deepEqual(suggestedTension("std_poly"), { minLbs: 48, maxLbs: 52, middleLbs: 50 });
  assert.deepEqual(startingTension(hyper, {}, null), { tensionMode: "lbs", tensionLbs: 50, tensionCrossesLbs: null });
  assert.equal(startingTension(mlt, { tensionLbs: 50 }, null).tensionLbs, 54, "50 doesn't suit a multi: its middle");
  assert.equal(startingTension(hyper, { tensionLbs: 51 }, null).tensionLbs, 51, "kept when it suits");
  const last = { stringId: 21, tensionMode: "lbs", tensionLbs: 52, tensionCrossesLbs: 50 };
  assert.deepEqual(startingTension(hyper, {}, last), { tensionMode: "lbs", tensionLbs: 52, tensionCrossesLbs: 50 });
  assert.equal(startingTension(mlt, {}, last).tensionLbs, 54, "another string: not last time's");
  assert.equal(startingTension(hyper, {}, { ...last, tensionMode: "stringer", tensionLbs: null }).tensionMode, "stringer");
});

test("the line under the value", () => {
  assert.equal(tensionNote(50, "std_poly"), "In the suggested range");
  assert.equal(tensionNote(55, "std_poly"), "Outside the suggested 48–52 lbs");
  assert.equal(tensionNote("", "std_poly"), null);
});

// ----- Starting from a Restring-page link -----
test("a Reorder link opens Review with the racket's last setup; a search link opens the string step", () => {
  const rackets = [{ id: 7, display_name: "Babolat Pure Aero 98" }, { id: 8, display_name: "Wilson Blade 98" }];
  const orders = [{
    id: 40, vendor_id: 1, created_at: "2026-11-01T10:00:00Z",
    items: [{ id: 1, item_type: "restring", player_racket_id: 7, racket_make_model: "Babolat Pure Aero 98", string_id: 21, gauge: "17", tension_lbs_mains: 52, tension_lbs_crosses: 50 }],
  }];
  const args = { rackets, orders, vendorId: 1, tiers: ctx.tiers, catalog: ctx.catalog };
  const review = startFromLink({ ...args, start: "review", racketId: "7" });
  assert.equal(review.step, 3);
  assert.deepEqual([review.state.racketId, review.state.stringId, review.state.gauge, review.state.tensionLbs, review.state.tensionCrossesLbs], [7, 21, "17", 52, 50]);
  assert.equal(review.focusSearch, false);
  assert.equal(review.openQuiz, false);
  // No restring of this racket here: the string step, racket chosen.
  assert.deepEqual(startFromLink({ ...args, start: "review", racketId: "8" }), { state: { racketId: 8, racketName: "Wilson Blade 98" }, step: 1, focusSearch: true, openQuiz: false });
  // Search: with two rackets and none linked, the racket step first.
  assert.deepEqual(startFromLink({ ...args, start: "string" }), { state: {}, step: 0, focusSearch: true, openQuiz: false });
  // Help me choose: the string step with the quiz open instead of the search focused.
  assert.deepEqual(startFromLink({ ...args, rackets: [rackets[0]], start: "quiz" }), { state: { racketId: 7, racketName: "Babolat Pure Aero 98" }, step: 1, focusSearch: false, openQuiz: true });
  assert.equal(startFromLink({ ...args, rackets: [rackets[0]], start: "string" }).step, 1);
  assert.equal(startFromLink({ ...args, start: null }), null);
});

// ----- Review: their balance -----
test("Review shows what they hold, and what's left once they use some", () => {
  const wallet = { loyalty_enabled: true, points: 192, credit_cents: 100, points_to_next_reward: 8, redeem_block_cents: 500 };
  assert.deepEqual(walletBalance(wallet, { points: 0, creditCents: 0, pointsOffer: { points: 100 } }), {
    have: "You have 192 points and $1 store credit", after: null, next: null,
  });
  assert.equal(walletBalance(wallet, { points: 100, creditCents: 100, pointsOffer: { points: 100 } }).after, "Left after this: 92 points · $0 store credit");
  assert.equal(walletBalance({ ...wallet, points: 40, credit_cents: 0, points_to_next_reward: 60 }, { pointsOffer: null }).next, "60 points more to your next $5 off");
  assert.equal(walletBalance({ points: 0, credit_cents: 0 }, {}), null);
  assert.equal(walletBalance(null, {}), null);
});

test("a Picked-for-you link opens Review with last time's setup and the suggested string", () => {
  const rackets = [{ id: 7, display_name: "Babolat Pure Aero 98" }];
  const orders = [{
    id: 40, vendor_id: 1, created_at: "2026-11-01T10:00:00Z",
    items: [{ id: 1, item_type: "restring", player_racket_id: 7, racket_make_model: "Babolat Pure Aero 98", string_id: 21, gauge: "17", tension_lbs_mains: 52, tension_lbs_crosses: 50 }],
  }];
  // Hyper-G Soft: comes in 17 and 18, so last time's 17 is kept.
  const soft = { ...HYPER_G, id: 28, name: "Hyper-G Soft", gauges: ["17", "18"], gauges_stocked: ["17", "18"] };
  const catalog = [...CATALOG, soft];
  const args = { start: "review", racketId: "7", rackets, orders, vendorId: 1, tiers: ctx.tiers, catalog };
  const other = soft;
  const picked = startFromLink({ ...args, stringId: String(other.id) });
  assert.equal(picked.step, 3);
  assert.equal(picked.state.stringId, other.id);
  assert.equal(picked.state.gauge, "17", "last time's gauge, which it comes in");
  // Only in 18: its own gauge instead.
  const only18 = { ...soft, gauges: ["18"], gauges_stocked: ["18"] };
  assert.equal(startFromLink({ ...args, catalog: [...CATALOG, only18], stringId: "28" }).state.gauge, "18");
  assert.deepEqual([picked.state.tensionLbs, picked.state.tensionCrossesLbs], [52, 50], "last time's tension");
  // A string the shop can't book: the string step, not last time's string.
  assert.deepEqual(startFromLink({ ...args, stringId: "99999" }), { state: { racketId: 7, racketName: "Babolat Pure Aero 98" }, step: 1, focusSearch: true, openQuiz: false });
});
