import { test } from "node:test";
import assert from "node:assert/strict";

import {
  filterModels,
  firstOpenGrip,
  gripOptions,
  groupRacketModels,
  lastShopSetup,
  modelChips,
  modelKey,
  purchasePoints,
  racketCheckoutItems,
  specLine,
  strungLabel,
  strungPriceCents,
  weightLabel,
} from "./racketShopModel.js";

const racket = (fields) => ({
  brand: "Solinco",
  description: null,
  specs: { head_size_sq_in: "100", string_pattern: "16x19" },
  grip_sizes: ["4 1/4", "4 3/8"],
  unavailable_grips: [],
  image_url: null,
  model_group: null,
  points_to_earn: 0,
  ...fields,
});
const B285 = racket({ id: 7, name: "Blackout V2 285", model_group: "Blackout V2", price_cents: 23999, points_to_earn: 239, specs: { head_size_sq_in: "100", string_pattern: "16x19", unstrung_weight_g: "285" }, unavailable_grips: ["4 3/8"] });
const B300 = racket({ id: 8, name: "Blackout V2 300", model_group: "Blackout V2", price_cents: 24999, points_to_earn: 249, specs: { head_size_sq_in: "100", string_pattern: "16x19", unstrung_weight_g: "300 g" }, image_url: "https://img/b300.jpg" });
const WHITEOUT = racket({ id: 9, name: "Whiteout 305", price_cents: 24900, points_to_earn: 249, specs: { head_size_sq_in: "98", string_pattern: "18x20", unstrung_weight_g: "305" } });

test("rackets sharing a model group are one model, lightest weight first, from the lowest price", () => {
  const models = groupRacketModels([B300, WHITEOUT, B285]);
  assert.deepEqual(models.map((model) => [model.key, model.name, model.variants.map((v) => v.id), model.fromCents, model.priceVaries]), [
    ["solinco-blackout-v2", "Blackout V2", [7, 8], 23999, true],
    ["solinco-whiteout-305", "Whiteout 305", [9], 24900, false],
  ]);
  assert.equal(models[0].imageUrl, "https://img/b300.jpg", "the first photo among its weights");
  assert.equal(models[0].pointsToEarn, 239);
  assert.equal(models[0].specLine, "Head 100 · 16x19");
  assert.deepEqual([weightLabel(B285), weightLabel(B300), weightLabel(racket({ name: "No weight" }))], ["285 g", "300 g", "No weight"]);
  assert.equal(modelKey(" Solinco ", "Blackout V2!"), "solinco-blackout-v2");
  assert.equal(specLine(racket({ specs: {} })), "");
});

test("filter chips by head size, only when there's more than one", () => {
  const models = groupRacketModels([B285, B300, WHITEOUT]);
  assert.deepEqual(modelChips(models).map((chip) => chip.label), ["All", "Head 98", "Head 100"]);
  assert.deepEqual(filterModels(models, "98").map((model) => model.name), ["Whiteout 305"]);
  assert.equal(filterModels(models, "all").length, 2);
  assert.deepEqual(modelChips(groupRacketModels([B285, B300])), []);
});

test("grips marked out are shown, not chosen", () => {
  assert.deepEqual(gripOptions(B285), [{ size: "4 1/4", out: false }, { size: "4 3/8", out: true }]);
  assert.equal(firstOpenGrip(B285), "4 1/4");
  assert.equal(firstOpenGrip({ ...B285, unavailable_grips: ["4 1/4", "4 3/8"] }), null);
});

// The booking model's fixtures: Hyper-G at $13.99 a set, booked under the poly tier.
const TIERS = [
  { id: 1, string_category: "std_poly", price_cents: 4500, taxable_cents: 1500 },
  { id: 9, string_category: null, price_cents: 2999, taxable_cents: 0 },
];
const HYPER_G = { id: 21, brand: "Solinco", name: "Hyper-G", category: "std_poly", gauges: ["17", "16L"], gauges_stocked: ["17", "16L"], in_stock: true, restring_price_cents: 4398, string_price_cents: 1399 };
const CATALOG = [HYPER_G];
const order = (id, createdAt, items, extra = {}) => ({ id, vendor_id: 1, created_at: createdAt, items, ...extra });
const item = (fields) => ({ item_type: "restring", racket_make_model: "Babolat Pure Aero 98", player_racket_id: 5, string_id: 21, gauge: "17", tension_lbs_mains: "52.0", tension_lbs_crosses: "52.0", ...fields });

test("strung to your spec: the newest restring at this shop with one of its strings, any racket", () => {
  const setup = lastShopSetup([
    order(1, "2026-08-01", [item({ gauge: "16L", tension_lbs_mains: "50", tension_lbs_crosses: "50" })]),
    order(2, "2026-10-01", [item({ racket_make_model: "Wilson Blade", player_racket_id: 6 })]),
    // Newer, but their own string: not something the shop can sell with a racket.
    order(3, "2026-11-01", [item({ string_id: null, gauge: null, own_string_text: "RPM Blast" })]),
    order(4, "2026-11-20", [item({})], { vendor_id: 2 }),
  ], { vendorId: 1, tiers: TIERS, catalog: CATALOG });
  assert.equal(setup.stringId, 21);
  assert.equal(setup.gauge, "17");
  assert.equal(setup.tensionLbs, 52);
  assert.equal(strungLabel(setup, CATALOG), "Hyper-G 17 · 52 lbs");
  assert.equal(strungPriceCents(setup, CATALOG), 1399, "labor is free with a racket: the string only");
  assert.equal(lastShopSetup([], { vendorId: 1, tiers: TIERS, catalog: CATALOG }), null);
  assert.equal(lastShopSetup([order(1, "2026-10-01", [item({ string_id: 99 })])], { vendorId: 1, tiers: TIERS, catalog: CATALOG }), null);
});

test("the checkout's items: the racket in its grip, and a string job for it when strung", () => {
  assert.deepEqual(racketCheckoutItems({ racket: B285, grip: "4 1/4", tiers: TIERS, catalog: CATALOG }), [
    { item_type: "racket", racket_product_id: 7, grip_size: "4 1/4" },
  ]);
  const strung = { stringId: 21, gauge: "17", tensionMode: "lbs", tensionLbs: 52, tensionCrossesLbs: null };
  const [, job] = racketCheckoutItems({ racket: B285, grip: "4 1/4", strung, tiers: TIERS, catalog: CATALOG });
  assert.equal(job.item_type, "restring");
  assert.equal(job.service_tier_id, 1);
  assert.equal(job.string_id, 21);
  assert.equal(job.gauge, "17");
  assert.equal(job.tension_lbs_mains, 52);
  assert.equal(job.racket_make_model, "Solinco Blackout V2 285");
  assert.equal(job.player_racket_id, undefined, "the new racket isn't one of their saved rackets yet");
});

test("points: the racket's rate, on the racket and the string", () => {
  assert.equal(purchasePoints(B285), 239);
  assert.equal(purchasePoints(B285, 1399), 253);
  assert.equal(purchasePoints({ ...B285, points_to_earn: 0 }, 1399), 0, "loyalty off: none");
});
