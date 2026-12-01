import { test } from "node:test";
import assert from "node:assert/strict";

import {
  bookableStrings,
  bookingCheckoutItem,
  bookingPriceCents,
  bookingSummary,
  loadBookingDraft,
  readyByLabel,
  saveBookingDraft,
  startingPoint,
  stepComplete,
  tensionChoices,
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
