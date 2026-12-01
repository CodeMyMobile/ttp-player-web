import assert from "node:assert/strict";
import test from "node:test";

import {
  distanceLabel,
  headerPointsLine,
  lastRestring,
  lastRestringOf,
  nearbyStringers,
  orderAgainCard,
  priceWithPointsCents,
  racketDisplayName,
  reorderPlan,
  restringStatusRows,
  shopArea,
  shopCardChips,
  shopCardLine,
  stringerListing,
  stringerTags,
  stringSetupLine,
} from "./entryV2.js";

const tiers = [
  { id: 1, name: "Restringing Only", price_cents: 2999, string_category: null },
  { id: 6, name: "Restringing + Premium Polyester", price_cents: 4999, string_category: "prem_poly" },
  { id: 9, name: "Restring + Natural Gut", price_cents: 8999, string_category: null, string_composition: "natural_gut" },
];

const restring = (overrides = {}) => ({
  item_type: "restring",
  service_tier_id: 6,
  string_id: 12,
  string_brand: "Solinco",
  string_name: "Hyper-G",
  gauge: "16L",
  tension_lbs_mains: "52.0",
  tension_lbs_crosses: "50.0",
  racket_make_model: "Babolat Pure Aero",
  unit_price_cents: 4499,
  ...overrides,
});

const order = (id, status, pickedUp, items = [restring()]) => ({
  id,
  vendor_id: 1,
  vendor_name: "The Tennis Garage",
  fulfillment_status: status,
  picked_up_at: pickedUp,
  created_at: pickedUp,
  items,
});

test("Order again uses the latest picked-up restring, not an open or cancelled one", () => {
  const latest = order(3, "picked_up", "2026-10-20T18:00:00Z", [restring({ racket_make_model: "Head Speed" })]);
  const orders = [
    order(1, "picked_up", "2026-09-01T18:00:00Z"),
    latest,
    order(4, "pending", "2026-11-01T18:00:00Z"),
    order(5, "cancelled", "2026-11-02T18:00:00Z"),
    order(6, "picked_up", "2026-11-03T18:00:00Z", [{ item_type: "racket", label: "New racket" }]),
  ];
  assert.equal(lastRestring(orders).order, latest);
  assert.equal(lastRestring([]), null);
  assert.equal(lastRestring(null), null);
});

test("the card shows today's price for the service, not what was paid", () => {
  const card = orderAgainCard(lastRestring([order(1, "picked_up", "2026-10-20T18:00:00Z")]), tiers);
  assert.equal(card.priceCents, 4999);
  assert.equal(card.string, "Solinco Hyper-G");
  assert.equal(card.tension, "52/50 lbs");
  assert.equal(card.racket, "Babolat Pure Aero");
  assert.equal(card.shop, "The Tennis Garage");
  assert.ok(card.date);
  // A service that's gone: no card rather than a made-up price.
  assert.equal(orderAgainCard(lastRestring([order(1, "picked_up", "2026-10-20T18:00:00Z", [restring({ service_tier_id: 99 })])]), tiers), null);
});

test("reorder keeps the string when the shop still stocks it", () => {
  const plan = reorderPlan({ item: restring(), tier: tiers[1], catalog: [{ id: 12, in_stock: true }, { id: 13 }] });
  assert.deepEqual(
    { stocked: plan.stocked, stringId: plan.stringId, gauge: plan.gauge, mains: plan.tensionMains, crosses: plan.tensionCrosses, split: plan.splitTension, racket: plan.racketMakeModel, tierId: plan.tierId },
    { stocked: true, stringId: "12", gauge: "16L", mains: 52, crosses: 50, split: true, racket: "Babolat Pure Aero", tierId: 6 },
  );
});

test("reorder sends the player to pick a string when theirs isn't stocked any more", () => {
  assert.equal(reorderPlan({ item: restring(), tier: tiers[1], catalog: [{ id: 13 }] }).stocked, false);
  assert.equal(reorderPlan({ item: restring(), tier: tiers[1], catalog: [{ id: 12, in_stock: false }] }).stocked, false);
});

test("reorder: own string, a described string, and a shop-chosen setup", () => {
  const own = reorderPlan({ item: restring({ service_tier_id: 1, string_id: null, own_string_text: "ALU Power 16L" }), tier: tiers[0] });
  assert.equal(own.ownString, "ALU Power 16L");
  assert.equal(own.stocked, true);
  assert.equal(reorderPlan({ item: restring({ service_tier_id: 1, string_id: null }), tier: tiers[0] }).stocked, false);

  const other = reorderPlan({ item: restring({ string_id: null, custom_string_text: "Tecnifibre X-One" }), tier: tiers[1], catalog: [] });
  assert.equal(other.stringId, "other");
  assert.equal(other.customString, "Tecnifibre X-One");

  const gut = reorderPlan({ item: restring({ service_tier_id: 9, string_id: null }), tier: tiers[2] });
  assert.equal(gut.stocked, true);
  assert.equal(gut.gauge, "");
});

test("reorder: same tension both ways isn't split, and advice stays advice", () => {
  const same = reorderPlan({ item: restring({ tension_lbs_crosses: "52" }), tier: tiers[1], catalog: [{ id: 12 }] });
  assert.equal(same.splitTension, false);
  const advice = reorderPlan({
    item: restring({ advice_requested: true, tension_lbs_mains: null, tension_lbs_crosses: null }),
    tier: tiers[1],
    catalog: [{ id: 12 }],
  });
  assert.equal(advice.adviceRequested, true);
  assert.equal(advice.tensionMains, 50);
});

test("stringers near you: within the radius when distances are known, every shop when not", () => {
  const near = { id: 1, distance_miles: 3.2 };
  const far = { id: 2, distance_miles: 40 };
  assert.deepEqual(nearbyStringers([near, far], 10), [near]);
  const noDistances = [{ id: 1, distance_miles: null }, { id: 2 }];
  assert.deepEqual(nearbyStringers(noDistances, 10), noDistances);
  assert.deepEqual(nearbyStringers([near, far], null), [near, far]);
  assert.equal(distanceLabel(near), "3.2 mi");
  assert.equal(distanceLabel({ distance_miles: null }), "");
});

test("stringer tags only say what the data backs", () => {
  assert.deepEqual(stringerTags({ turnaround_days: 3 }, { stringCount: 24, takesOwnString: true }), [
    "3-day turnaround",
    "24 strings in stock",
    "Bring your own string",
  ]);
  assert.deepEqual(stringerTags({}, {}), []);
  assert.deepEqual(stringerTags({ turnaround_days: 0 }, { stringCount: 1 }), ["1 string in stock"]);
});

test("Open now only while the shop's hours say so", () => {
  const hours = { mon: "09:00-17:00", tue: "09:00-17:00", wed: "09:00-17:00", thu: "09:00-17:00", fri: "09:00-17:00" };
  // Wed 5 Nov 2026, noon and 8 PM in Los Angeles.
  assert.deepEqual(stringerTags({ hours }, { now: new Date("2026-11-04T20:00:00Z") }), ["Open now"]);
  assert.deepEqual(stringerTags({ hours }, { now: new Date("2026-11-05T04:00:00Z") }), []);
});

test("the card's price is the shop's price for that string when it has one", () => {
  const entry = lastRestring([order(1, "picked_up", "2026-10-20T18:00:00Z")]);
  const stringId = entry.item.string_id;
  const priced = [{ id: stringId, string_price_cents: 2000, restring_price_cents: 4999 + 1 }];
  assert.equal(orderAgainCard(entry, tiers, priced).priceCents, 5000);
  // Not priced, or another string: the service's price.
  assert.equal(orderAgainCard(entry, tiers, [{ id: stringId, string_price_cents: null, restring_price_cents: null }]).priceCents, 4999);
  assert.equal(orderAgainCard(entry, tiers, [{ id: -1, string_price_cents: 2000, restring_price_cents: 5000 }]).priceCents, 4999);
});

test("stringer listing: every shop without a location, the nearest few when none are in range", () => {
  const garage = { id: 1, distance_miles: 4.9 };
  const valley = { id: 2, distance_miles: 18 };
  const oc = { id: 3, distance_miles: 41 };
  const sd = { id: 4, distance_miles: 120 };
  const far = [sd, garage, oc, valley];

  assert.deepEqual(stringerListing(far, { hasLocation: true, radiusMiles: 10 }), { mode: "nearby", vendors: [garage] });
  assert.deepEqual(stringerListing(far, { hasLocation: true, radiusMiles: 3 }), { mode: "nearest", vendors: [garage, valley, oc] });
  assert.deepEqual(stringerListing(far, { hasLocation: false, radiusMiles: null }), { mode: "all", vendors: far });
  assert.deepEqual(stringerListing([], { hasLocation: true, radiusMiles: 10 }), { mode: "none", vendors: [] });
  // Shops without coordinates can't be ruled out, so they still show.
  const unplaced = [{ id: 5, distance_miles: null }];
  assert.deepEqual(stringerListing(unplaced, { hasLocation: true, radiusMiles: 3 }), { mode: "nearby", vendors: unplaced });
});

// ----- Restring page: header, status, Restring again -----

test("the header's points line from the Garage wallet, or nothing without points", () => {
  assert.equal(headerPointsLine({ points: 192, redeemable_cents: 500 }), "192 points · $5 off ready to use");
  assert.equal(headerPointsLine({ points: 45, redeemable_cents: 0, points_to_next_reward: 55, redeem_block_cents: 500 }), "45 points · 55 more to $5 off");
  assert.equal(headerPointsLine({ points: 0 }), null);
  assert.equal(headerPointsLine(null), null);
});

test("the racket's name: the saved racket, else the typed name, never a bare 'Test'", () => {
  const rackets = [{ id: 7, display_name: "Babolat Pure Aero 98" }];
  assert.equal(racketDisplayName({ player_racket_id: 7, racket_make_model: "Test" }, rackets), "Babolat Pure Aero 98");
  assert.equal(racketDisplayName({ racket_make_model: "Wilson Blade 98" }, rackets), "Wilson Blade 98");
  assert.equal(racketDisplayName({ racket_make_model: "Test" }, rackets), "Your racket");
  assert.equal(racketDisplayName({ racket_make_model: "" }), "Your racket");
});

test("a racket's last restring, and the string line", () => {
  const orders = [
    { id: 1, fulfillment_status: "picked_up", picked_up_at: "2026-10-01", items: [{ service_tier_id: 3, player_racket_id: 7, string_brand: "Head", string_name: "Syn Gut", gauge: "16", tension_lbs_mains: 54 }] },
    { id: 2, fulfillment_status: "picked_up", picked_up_at: "2026-11-01", items: [{ service_tier_id: 3, player_racket_id: 8, string_brand: "Solinco", string_name: "Hyper-G", gauge: "17", tension_lbs_mains: 52, tension_lbs_crosses: 50 }] },
  ];
  assert.equal(lastRestringOf(orders).order.id, 2, "any racket: the newest");
  assert.equal(lastRestringOf(orders, { id: 7, display_name: "Pure Aero" }).order.id, 1);
  assert.equal(lastRestringOf(orders, { id: 9, display_name: "Ezone" }), null);
  assert.equal(stringSetupLine(orders[0].items[0]), "Head Syn Gut 16 · 54 lbs");
  assert.equal(stringSetupLine(orders[1].items[0]), "Solinco Hyper-G 17 · 52/50 lbs");
});

test("the price with points, by checkout's rule (whole $5 rewards that fit)", () => {
  const wallet = { redeemable_points: 192, redeem_block_points: 100, redeem_block_cents: 500 };
  assert.equal(priceWithPointsCents(4398, wallet), 3898);
  assert.equal(priceWithPointsCents(4398, { ...wallet, redeemable_points: 450 }), 2398);
  assert.equal(priceWithPointsCents(4398, { ...wallet, redeemable_points: 40 }), null);
  assert.equal(priceWithPointsCents(400, wallet), null, "a reward bigger than the price doesn't fit");
});

test("status rows: ready first, then being strung; racket sales and picked-up left out", () => {
  const rows = restringStatusRows([
    { id: 1, fulfillment_status: "in_progress", created_at: "2026-11-28", vendor_name: "The Tennis Garage", items: [{ service_tier_id: 3, racket_make_model: "Wilson Blade 98" }] },
    { id: 2, fulfillment_status: "ready_for_pickup", created_at: "2026-11-20", vendor_name: "The Tennis Garage", items: [{ service_tier_id: 3, player_racket_id: 7 }] },
    { id: 3, fulfillment_status: "pending", created_at: "2026-11-29", vendor_name: "The Tennis Garage", items: [{ item_type: "racket" }] },
    { id: 4, fulfillment_status: "picked_up", items: [{ service_tier_id: 3 }] },
  ], [{ id: 7, display_name: "Babolat Pure Aero 98" }], (order) => (order.id === 1 ? "Tue, Dec 1" : null));
  assert.deepEqual(rows, [
    { id: 2, tone: "green", title: "Ready to pick up", detail: "Babolat Pure Aero 98 · The Tennis Garage" },
    { id: 1, tone: "neutral", title: "Being strung", detail: "ready Tue, Dec 1 · Wilson Blade 98" },
  ]);
});

// ----- The stringer card -----
const GARAGE_HOURS = { mon: "08:00-20:00", tue: "08:00-20:00", wed: "08:00-20:00", thu: "08:00-20:00", fri: "08:00-20:00", sat: "08:00-20:00", sun: "08:00-17:00" };
const garage = { name: "The Tennis Garage", address: "12625 Westminster Ave, Los Angeles, CA 90066, USA", distance_miles: 0.5, hours: GARAGE_HOURS, turnaround_days: 1 };

test("the card's line: the neighbourhood the shop set, else its city; distance; rating", () => {
  assert.equal(shopCardLine({ ...garage, neighborhood: "Mar Vista" }, 5), "Mar Vista · 0.5 mi · 5.0\u00a0★");
  assert.equal(shopCardLine(garage, 4.66), "Los Angeles · 0.5 mi · 4.7\u00a0★");
  assert.equal(shopCardLine({ ...garage, distance_miles: null }, null), "Los Angeles");
  assert.equal(shopArea({ address: "Somewhere" }), "");
});

test("at most two chips: open status with hours, then the turnaround", () => {
  // 10:15 and 06:30 on a Friday in Los Angeles (PDT, UTC-7).
  assert.deepEqual(shopCardChips(garage, new Date("2026-10-02T17:15:00Z")), [
    { label: "Open until 8 PM", tone: "green" },
    { label: "Ready in 1 day", tone: "neutral" },
  ]);
  assert.deepEqual(shopCardChips(garage, new Date("2026-10-02T13:30:00Z"))[0], { label: "Opens 8 AM", tone: "neutral" });
  assert.deepEqual(shopCardChips({ ...garage, hours: null, turnaround_days: 0 }), [{ label: "Ready same day", tone: "neutral" }]);
  assert.deepEqual(shopCardChips({ ...garage, hours: null, turnaround_days: 3 }), [{ label: "Ready in 3 days", tone: "neutral" }]);
});
