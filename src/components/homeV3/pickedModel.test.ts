import assert from "node:assert/strict";
import test from "node:test";

import { softerStringPick } from "./pickedModel";

const TIERS = [{ id: 5, string_category: "std_poly", price_cents: 4500, taxable_cents: 1500 }];
const HYPER_G = { id: 8, brand: "Solinco", name: "Hyper-G", category: "std_poly", gauges: ["17"], gauges_stocked: ["17"], in_stock: true, restring_price_cents: 4398, string_price_cents: 1399, softer_string_id: 28 };
const SOFT = { id: 28, brand: "Solinco", name: "Hyper-G Soft", category: "std_poly", gauges: ["17", "18"], gauges_stocked: ["17", "18"], in_stock: true, restring_price_cents: 4398, string_price_cents: 1399, softer_string_id: null };
const orders = [{
  id: 40, vendor_id: 1, vendor_name: "The Tennis Garage", fulfillment_status: "picked_up", picked_up_at: "2026-11-14T17:00:00Z",
  items: [{ service_tier_id: 5, player_racket_id: 5, racket_make_model: "Babolat Pure Aero 98", string_id: 8, gauge: "17", tension_lbs_mains: 52 }],
}];
const rackets = [{ id: 5, display_name: "Babolat Pure Aero 98" }];

test("after a Hyper-G restring: try its softer version, priced, to Review with it", () => {
  const pick = softerStringPick({ orders, rackets, catalog: [HYPER_G, SOFT], tiers: TIERS });
  assert.equal(pick?.title, "Try Hyper-G Soft next time");
  assert.equal(pick?.detail, "Softer version of Hyper-G · $43.98 strung");
  assert.equal(pick?.cta, "Use it");
  assert.equal(pick?.href, "/thetennisgarage/restring?start=review&racket=5&string=28");
});

test("nothing without a linked softer string the shop can book", () => {
  assert.equal(softerStringPick({ orders, rackets, catalog: [{ ...HYPER_G, softer_string_id: null }, SOFT], tiers: TIERS }), null, "no link");
  assert.equal(softerStringPick({ orders, rackets, catalog: [HYPER_G, { ...SOFT, in_stock: false }], tiers: TIERS }), null, "out of stock");
  assert.equal(softerStringPick({ orders, rackets, catalog: [HYPER_G], tiers: TIERS }), null, "not at this shop");
  assert.equal(softerStringPick({ orders: [], rackets, catalog: [HYPER_G, SOFT], tiers: TIERS }), null, "no restring yet");
});

test("another brand's softer string names its brand", () => {
  const nxt = { ...SOFT, id: 7, brand: "Wilson", name: "NXT" };
  const pick = softerStringPick({ orders, rackets, catalog: [{ ...HYPER_G, softer_string_id: 7 }, nxt], tiers: TIERS });
  assert.equal(pick?.title, "Try Wilson NXT next time");
});
