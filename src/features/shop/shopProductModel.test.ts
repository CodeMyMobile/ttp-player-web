import test from "node:test";
import assert from "node:assert/strict";
import type { ShopGrip, ShopProduct, ShopWeight } from "../../api/shop";
import {
  buyButton,
  defaultGrip,
  defaultWeight,
  gripNote,
  isNotFound,
  parseSelection,
  pointsLabel,
  resolveSelection,
  serializeSelection,
  specRows,
  weightLabel,
} from "./shopProductModel";

const grip = (grip_size: string, in_stock = true, low_stock = false): ShopGrip => ({ grip_size, in_stock, low_stock });

const weight = (id: number, grams: number | null, grips: ShopGrip[], extra: Partial<ShopWeight> = {}): ShopWeight => ({
  racket_product_id: id,
  weight_g: grams,
  price_cents: 23999,
  image_url: null,
  specs: {},
  stringer_note: null,
  picked_by: null,
  in_stock: grips.some((item) => item.in_stock),
  grips,
  points_to_earn: 240,
  ...extra,
});

const W285 = weight(11, 285, [grip("4 1/4"), grip("4 3/8", false)]);
const W300 = weight(12, 300, [grip("4 1/4", true, true), grip("4 3/8")], { price_cents: 24999 });
const WOUT = weight(10, 270, [grip("4 1/4", false)]);

test("link selection round-trips, and junk is ignored", () => {
  assert.deepEqual(parseSelection("?w=12&g=4+1%2F4"), { weightId: 12, grip: "4 1/4" });
  assert.equal(serializeSelection({ weightId: 12, grip: "4 1/4" }), "w=12&g=4+1%2F4");
  assert.deepEqual(parseSelection(serializeSelection({ weightId: 12, grip: "4 3/8" })), { weightId: 12, grip: "4 3/8" });
  assert.deepEqual(parseSelection("?w=abc&g="), { weightId: null, grip: null });
  assert.deepEqual(parseSelection(""), { weightId: null, grip: null });
  assert.equal(serializeSelection({ weightId: null, grip: "4 1/4" }), "");
});

test("defaults: the lightest weight in stock; a grip only when it's the only one in stock", () => {
  assert.equal(defaultWeight([WOUT, W285, W300])?.racket_product_id, 11);
  assert.equal(defaultWeight([WOUT]), null);
  assert.equal(defaultGrip(W285), "4 1/4");
  assert.equal(defaultGrip(W300), null);
  assert.equal(defaultGrip(null), null);
});

test("the link's choice is kept only while it can be bought", () => {
  const weights = [WOUT, W285, W300];
  assert.deepEqual(resolveSelection(weights, { weightId: 12, grip: "4 3/8" }), { weightId: 12, grip: "4 3/8" });
  // Out-of-stock grip → no grip (two others in stock, so none is picked for you).
  assert.deepEqual(resolveSelection(weights, { weightId: 12, grip: "4 5/8" }), { weightId: 12, grip: null });
  // Out-of-stock weight → the default weight, and its only in-stock grip.
  assert.deepEqual(resolveSelection(weights, { weightId: 10, grip: "4 1/4" }), { weightId: 11, grip: "4 1/4" });
  // An out-of-stock grip on the default weight is never chosen.
  assert.deepEqual(resolveSelection(weights, { weightId: 11, grip: "4 3/8" }), { weightId: 11, grip: "4 1/4" });
  assert.deepEqual(resolveSelection(weights, { weightId: 999, grip: null }), { weightId: 11, grip: "4 1/4" });
  assert.deepEqual(resolveSelection([WOUT], { weightId: 10, grip: "4 1/4" }), { weightId: null, grip: null });
});

test("labels for weights and grips", () => {
  assert.equal(weightLabel(W285), "285 g");
  assert.equal(weightLabel(weight(1, null, [])), "Standard");
  assert.equal(gripNote(grip("4", false)), "Out of stock");
  assert.equal(gripNote(grip("4", true, true)), "Only a few left");
  assert.equal(gripNote(grip("4")), null);
});

test("specs: shared first, the weight's own values win, units only on bare numbers", () => {
  const rows = specRows(
    { head_size_sq_in: "100", length_in: "27", string_pattern: "16x19" },
    weight(1, 300, [], { specs: { unstrung_weight_g: "300 g", strung_weight_g: 316, swingweight: "" } }),
  );
  assert.deepEqual(rows, [
    { label: "Head size", value: "100 sq in" },
    { label: "Length", value: "27 in" },
    { label: "Unstrung weight", value: "300 g" },
    { label: "Strung weight", value: "316 g" },
    { label: "String pattern", value: "16x19" },
  ]);
  assert.deepEqual(specRows(null, null), []);
});

test("points", () => {
  const seller = { points: { points_per_dollar: 1, point_value_cents: 5, redeem_block_points: 100, redeem_block_cents: 500, points_expiry_months: 12 } };
  assert.equal(pointsLabel(240, seller), "Earn 240 points (about $12)");
  assert.equal(pointsLabel(250, seller), "Earn 250 points (about $12.50)");
  assert.equal(pointsLabel(240, { points: null }), "Earn 240 points");
  assert.equal(pointsLabel(0, seller), null);
  assert.equal(pointsLabel(null, seller), null);
});

test("Buy is on only with a weight and a grip", () => {
  const product = { weights: [WOUT, W285, W300] } as unknown as ShopProduct;
  assert.deepEqual(buyButton(product, { weightId: 12, grip: "4 3/8" }), { label: "Buy · $249.99", enabled: true, hint: null });
  assert.deepEqual(buyButton(product, { weightId: 12, grip: null }), { label: "Buy · $249.99", enabled: false, hint: "Choose a grip size" });
  assert.deepEqual(buyButton(product, { weightId: null, grip: null }), { label: "Buy", enabled: false, hint: "Choose a weight" });
  assert.deepEqual(buyButton({ weights: [WOUT] } as unknown as ShopProduct, { weightId: null, grip: null }), { label: "Buy", enabled: false, hint: "Out of stock" });
});

test("404 is 'not available', anything else is an error", () => {
  assert.equal(isNotFound(Object.assign(new Error("x"), { status: 404 })), true);
  assert.equal(isNotFound(Object.assign(new Error("x"), { status: 500 })), false);
  assert.equal(isNotFound(null), false);
});

test("stringing copy: offers Unstrung only when the API does", async () => {
  const { stringingPerk } = await import("./shopProductModel");
  const strung = { labor_free: true, strings: [] };
  assert.deepEqual(stringingPerk({ ...strung, unstrung_available: true }), {
    title: "Free stringing labor",
    detail: "Choose your string at checkout, or buy it unstrung",
  });
  assert.deepEqual(stringingPerk(strung), { title: "Free stringing labor", detail: "You choose the string at checkout" });
  assert.deepEqual(stringingPerk(null), { title: "Free stringing labor", detail: "You choose the string at checkout" });
});

// ---- Shop V1 mobile polish (ttp-api #536) ----

const option = (id: number) => ({
  id, brand: "Solinco", name: `String ${id}`, category: "poly", category_label: "Poly", material: null, feel_group: null,
  short_description: null, gauges: ["17"], price_cents: 1800, tension_default_lbs: 52, tension_min_lbs: 45, tension_max_lbs: 58,
});

test("ready label: the API's strung label, or the grip's unstrung label, else the product's", async () => {
  const { readyLabel } = await import("./shopProductModel");
  const product = { ready: { strung: "Ready tomorrow", unstrung: "Ready to collect now" } };
  assert.equal(readyLabel(product, { ready: "Ready Monday" }, true), "Ready tomorrow");
  assert.equal(readyLabel(product, { ready: "Ready Monday" }, false), "Ready Monday");
  assert.equal(readyLabel(product, { ready: null }, false), "Ready to collect now");
  assert.equal(readyLabel(product, null, false), "Ready to collect now");
  assert.equal(readyLabel({ ready: { strung: "Ready in about 3 days", unstrung: null } }, null, true), "Ready in about 3 days");
  assert.equal(readyLabel({ ready: { strung: null, unstrung: null } }, null, false), null);
  // An older API with no ready block: nothing, never a guess.
  assert.equal(readyLabel({}, null, true), null);
});

test("preselect: the weight's string, Unstrung when null, and never over the player's choice", async () => {
  const { preselectChoice, effectiveChoice, hasChoice } = await import("./shopProductModel");
  const { UNSTRUNG, NO_STRING } = await import("./shopCheckoutModel");
  const options = [option(7), option(9)];
  assert.deepEqual(preselectChoice({ preselect_string_id: 9 }, options, true), { stringId: 9, gauge: "17", tensionLbs: 52 });
  assert.deepEqual(preselectChoice({ preselect_string_id: null }, options, true), UNSTRUNG);
  assert.deepEqual(preselectChoice({}, options, true), UNSTRUNG);
  // Unstrung not on offer: the picker asks.
  assert.deepEqual(preselectChoice({ preselect_string_id: null }, options, false), NO_STRING);
  // A string that isn't on offer any more: the picker asks, rather than Unstrung.
  assert.deepEqual(preselectChoice({ preselect_string_id: 3 }, options, true), NO_STRING);
  assert.deepEqual(preselectChoice(null, options, true), UNSTRUNG);
  // The player's (or the link's) choice wins.
  assert.equal(hasChoice(NO_STRING), false);
  assert.deepEqual(effectiveChoice({ stringId: 7, gauge: "17", tensionLbs: 55 }, { preselect_string_id: 9 }, options, true), { stringId: 7, gauge: "17", tensionLbs: 55 });
  assert.deepEqual(effectiveChoice(UNSTRUNG, { preselect_string_id: 9 }, options, true), UNSTRUNG);
  assert.deepEqual(effectiveChoice(NO_STRING, { preselect_string_id: 9 }, options, true).stringId, 9);
});

test("stock line for the chosen grip", async () => {
  const { stockLine, findGrip } = await import("./shopProductModel");
  assert.deepEqual(stockLine(grip("4 1/4")), { text: "In stock in 4 1/4", tone: "ok" });
  assert.deepEqual(stockLine(grip("4 1/4", true, true)), { text: "Only 1–2 left in 4 1/4", tone: "low" });
  assert.deepEqual(stockLine(grip("4 3/8", false)), { text: "Not in this grip — choose another", tone: "out" });
  assert.equal(stockLine(null), null);
  assert.equal(findGrip(W300, "4 1/4")?.low_stock, true);
  assert.equal(findGrip(W300, null), null);
  assert.equal(findGrip(null, "4 1/4"), null);
});

test("distance from the player's stored location", async () => {
  const { distanceLabel, storedPlayerLocation, toLatLng } = await import("./shopProductModel");
  const shop = { lat: 34.007728, lng: -118.441236 };
  // Santa Monica Pier → Mar Vista, about 3 miles.
  assert.equal(distanceLabel({ lat: 34.0094, lng: -118.4973 }, shop), "3.2 mi");
  assert.equal(distanceLabel(shop, shop), "0.1 mi");
  // Downtown San Diego: whole miles.
  assert.equal(distanceLabel({ lat: 32.7157, lng: -117.1611 }, shop), "116 mi");
  assert.equal(distanceLabel(null, shop), null);
  assert.equal(distanceLabel(shop, null), null);
  const storage = (value: string | null) => ({ getItem: () => value });
  assert.deepEqual(storedPlayerLocation(storage(JSON.stringify({ label: "Santa Monica", lat: 34.0195, lng: -118.4912 }))), { lat: 34.0195, lng: -118.4912 });
  assert.equal(storedPlayerLocation(storage(JSON.stringify({ label: "Somewhere", lat: null, lng: null }))), null);
  assert.equal(storedPlayerLocation(storage("{not json")), null);
  assert.equal(storedPlayerLocation(storage(null)), null);
  assert.equal(storedPlayerLocation(null), null);
  assert.equal(storedPlayerLocation({ getItem: () => { throw new Error("blocked"); } }), null);
  assert.equal(toLatLng({ lat: 120, lng: 0 }), null);
  assert.deepEqual(toLatLng({ lat: "34.1", lng: "-118.2" }), { lat: 34.1, lng: -118.2 });
});

test("pickup block lines: the place, today's hours, and the buy bar", async () => {
  const { pickupPlaceLine, todayHoursLine, buyBarLine } = await import("./shopProductModel");
  assert.equal(pickupPlaceLine({ name: "The Tennis Garage", neighborhood: "Mar Vista" }, "2.3 mi"), "The Tennis Garage · Mar Vista · 2.3 mi");
  assert.equal(pickupPlaceLine({ name: "The Tennis Garage", neighborhood: null }, null), "The Tennis Garage");
  const hours = { mon: "08:00-20:00", tue: "08:00-20:00", wed: "08:00-20:00", thu: "08:00-20:00", fri: "08:00-20:00", sat: "08:00-20:00", sun: "08:00-17:00" };
  // Wednesday 10:00 and Sunday 10:00 in Los Angeles, whatever the viewer's timezone.
  assert.equal(todayHoursLine({ hours, timezone: "America/Los_Angeles" }, new Date("2026-12-02T18:00:00Z")), "Open today 8 AM – 8 PM");
  assert.equal(todayHoursLine({ hours, timezone: "America/Los_Angeles" }, new Date("2026-12-06T18:00:00Z")), "Open today 8 AM – 5 PM");
  assert.equal(todayHoursLine({ hours: { ...hours, wed: "closed" }, timezone: "America/Los_Angeles" }, new Date("2026-12-02T18:00:00Z")), "Closed today");
  assert.equal(todayHoursLine({ hours: null, timezone: "America/Los_Angeles" }), null);
  assert.equal(buyBarLine("Ready tomorrow", "Mar Vista"), "Ready tomorrow · pick up in Mar Vista");
  assert.equal(buyBarLine(null, "Mar Vista"), "Pick up in Mar Vista");
  assert.equal(buyBarLine("Ready today", null), "Ready today");
  assert.equal(buyBarLine(null, null), "");
});

test("the gallery: the racket's photos in order; the weight's image only when there are none", async () => {
  const { galleryImages } = await import("./shopProductModel");
  const photo = (name: string, extra = {}) => ({ url_400: `${name}-400.jpg`, url_800: `${name}-800.jpg`, url_1600: `${name}-1600.jpg`, original_url: null, alt: null, width: 2000, height: 2500, ...extra });
  const data = (product: object) => ({ product: { brand: "Solinco", name: "Blackout V2", image_url: "old.jpg", ...product } }) as unknown as ShopProduct;
  const three = galleryImages(data({ images: [photo("a"), photo("b", { alt: "The throat" }), photo("c")] }), { image_url: "weight.jpg" });
  assert.deepEqual(three.map((view) => view.src), ["a-800.jpg", "b-800.jpg", "c-800.jpg"]);
  assert.deepEqual(three.map((view) => view.alt), ["Solinco Blackout V2", "The throat", "Solinco Blackout V2"]);
  assert.equal(three[0].srcSet, "a-800.jpg 800w, a-1600.jpg 1600w");
  // The API's fallback entry (no versions) is the racket's photo; the weight's isn't used.
  const fallback = galleryImages(data({ images: [{ url_400: null, url_800: null, url_1600: null, original_url: "old.jpg" }] }), { image_url: "weight.jpg" });
  assert.deepEqual(fallback.map((view) => [view.src, view.srcSet]), [["old.jpg", undefined]]);
  // No photos at all: the weight's image_url, then the product's.
  assert.deepEqual(galleryImages(data({ images: [] }), { image_url: "weight.jpg" }).map((view) => view.src), ["weight.jpg"]);
  assert.deepEqual(galleryImages(data({ images: [{ url_400: null, url_800: null, original_url: null }] }), null).map((view) => view.src), ["old.jpg"]);
  assert.deepEqual(galleryImages(data({ image_url: null }), null), []);
});
