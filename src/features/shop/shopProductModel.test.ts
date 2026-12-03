import test from "node:test";
import assert from "node:assert/strict";
import type { ShopGrip, ShopProduct, ShopWeight } from "../../api/shop";
import {
  buyButton,
  collectLine,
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

test("points, collect line", () => {
  const seller = { points: { points_per_dollar: 1, point_value_cents: 5, redeem_block_points: 100, redeem_block_cents: 500, points_expiry_months: 12 } };
  assert.equal(pointsLabel(240, seller), "Earn 240 points (about $12)");
  assert.equal(pointsLabel(250, seller), "Earn 250 points (about $12.50)");
  assert.equal(pointsLabel(240, { points: null }), "Earn 240 points");
  assert.equal(pointsLabel(0, seller), null);
  assert.equal(pointsLabel(null, seller), null);
  assert.equal(collectLine({ name: "The Tennis Garage", ready_estimate: { days: 1, label: "ready tomorrow" } }), "Collect at The Tennis Garage · ready tomorrow");
  assert.equal(collectLine({ name: "The Tennis Garage", ready_estimate: null }), "Collect at The Tennis Garage");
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
  const { buyBarNote, stringingPerk } = await import("./shopProductModel");
  const strung = { labor_free: true, strings: [] };
  assert.deepEqual(stringingPerk({ ...strung, unstrung_available: true }), {
    title: "Free stringing labor",
    detail: "Choose your string at checkout, or buy it unstrung",
  });
  assert.deepEqual(stringingPerk(strung), { title: "Free stringing labor", detail: "You choose the string at checkout" });
  assert.deepEqual(stringingPerk(null), { title: "Free stringing labor", detail: "You choose the string at checkout" });
  assert.equal(buyBarNote({ ...strung, unstrung_available: true }), "Plus tax, and your string if you want it strung");
  assert.equal(buyBarNote(strung), "Plus your string and tax at checkout");
});
