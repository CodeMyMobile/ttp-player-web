import test from "node:test";
import assert from "node:assert/strict";
import type { ShopRacketCard, ShopSeller } from "../../api/shop";
import {
  formatShopPrice,
  isShopSeller,
  racketCardView,
  racketCards,
  restringService,
  sellerLine,
  serviceLine,
} from "./shopHomeModel";

const card = (extra: Partial<ShopRacketCard> = {}): ShopRacketCard => ({
  slug: "solinco-blackout-v2",
  brand: "Solinco",
  name: "Blackout V2",
  image_url: null,
  from_price_cents: 22999,
  weights_count: 2,
  in_stock: true,
  is_stringers_pick: false,
  picked_by: null,
  ...extra,
});

const seller = (extra: Partial<ShopSeller> = {}): ShopSeller => ({
  id: 1,
  name: "The Tennis Garage",
  slug: "thetennisgarage",
  profile_path: "/thetennisgarage",
  address: "12625 Westminster Ave, Los Angeles, CA 90066, USA",
  neighborhood: "Mar Vista",
  public_phone: "+13104635004",
  phone_href: "tel:+13104635004",
  sms_href: "sms:+13104635004",
  hours: { mon: "08:00-20:00", tue: "08:00-20:00", wed: "08:00-20:00", thu: "08:00-20:00", fri: "08:00-20:00", sat: "08:00-20:00", sun: "08:00-17:00" },
  timezone: null,
  collection_details: null,
  turnaround_days: 1,
  tax_rate: 0.1025,
  exchange_policy: null,
  ready_estimate: { days: 1, label: "ready tomorrow" },
  points: null,
  ...extra,
});

test("prices", () => {
  assert.equal(formatShopPrice(23999), "$239.99");
  assert.equal(formatShopPrice(24000), "$240");
  assert.equal(formatShopPrice(2999), "$29.99");
  assert.equal(formatShopPrice(null), "");
});

test("a racket card: 'from' and weights only when there's a choice of weight", () => {
  assert.deepEqual(
    [racketCardView(card()).priceLabel, racketCardView(card()).weightsLabel],
    ["from $229.99", "2 weights"],
  );
  const single = racketCardView(card({ weights_count: 1, from_price_cents: 23999 }));
  assert.deepEqual([single.priceLabel, single.weightsLabel], ["$239.99", null]);
});

test("Stringer's pick is the only badge, with the stringer's name when there is one", () => {
  assert.equal(racketCardView(card()).pickLabel, null);
  assert.equal(racketCardView(card({ is_stringers_pick: true, picked_by: "Rob" })).pickLabel, "Picked by Rob");
  assert.equal(racketCardView(card({ is_stringers_pick: true, picked_by: "  " })).pickLabel, "Stringer's pick");
});

test("out of stock rackets go last, otherwise the API's order", () => {
  const views = racketCards([
    card({ slug: "a", in_stock: false }),
    card({ slug: "b" }),
    card({ slug: "c" }),
  ]);
  assert.deepEqual(views.map((view) => [view.slug, view.outOfStock]), [["b", false], ["c", false], ["a", true]]);
  assert.deepEqual(racketCards([]), []);
  assert.deepEqual(racketCards(undefined), []);
});

test("the restringing line", () => {
  const service = { kind: "restring", name: "Restringing", from_price_cents: 2999, turnaround_days: 1, path: "/thetennisgarage/restring" };
  assert.equal(restringService([service])?.path, "/thetennisgarage/restring");
  assert.equal(restringService([]), null);
  assert.equal(serviceLine(service, seller()), "From $29.99 · ready tomorrow");
  assert.equal(serviceLine(service, seller({ ready_estimate: { days: 3, label: "ready in about 3 days" } })), "From $29.99 · ready in about 3 days");
  assert.equal(serviceLine(service, seller({ ready_estimate: null })), "From $29.99");
  assert.equal(serviceLine({ ...service, from_price_cents: null }, seller({ ready_estimate: null })), "");
});

test("the seller line uses the shop's hours on its own clock", () => {
  // Wednesday 10:00 in Los Angeles.
  const open = new Date("2026-12-02T18:00:00Z");
  assert.equal(sellerLine(seller(), open), "Mar Vista · Open now · until 8 PM");
  assert.equal(sellerLine(seller({ hours: null, neighborhood: null }), open), "");
});

test("which shop page gets the link to the shop", () => {
  const s = { id: 1, slug: "thetennisgarage" };
  assert.equal(isShopSeller(s, { id: 1 }, "anything"), true);
  assert.equal(isShopSeller(s, { id: "1" }, null), true);
  assert.equal(isShopSeller(s, null, "TheTennisGarage"), true);
  assert.equal(isShopSeller(s, { id: 2 }, "otherstringer"), false);
  assert.equal(isShopSeller(null, { id: 1 }, "thetennisgarage"), false);
});

test("the pickup chip: the neighbourhood and whether it's open, on the shop's clock", async () => {
  const { pickupChip } = await import("./shopHomeModel");
  const la = { timezone: "America/Los_Angeles" };
  // Wednesday 10:00, Wednesday 06:30, Wednesday 21:00 and Sunday 18:00 in Los Angeles.
  assert.equal(pickupChip(seller(la), new Date("2026-12-02T18:00:00Z")), "Pick up in Mar Vista · Open until 8 PM");
  assert.equal(pickupChip(seller(la), new Date("2026-12-02T14:30:00Z")), "Pick up in Mar Vista · Opens 8 AM");
  assert.equal(pickupChip(seller(la), new Date("2026-12-03T05:00:00Z")), "Pick up in Mar Vista · Opens tomorrow 8 AM");
  assert.equal(pickupChip(seller(la), new Date("2026-12-07T02:00:00Z")), "Pick up in Mar Vista · Opens tomorrow 8 AM");
  assert.equal(pickupChip(seller({ ...la, hours: null })), "Pick up in Mar Vista");
  assert.equal(pickupChip(seller({ ...la, neighborhood: null, hours: null })), "Pick up at The Tennis Garage");
});

test("card photos: url_400 first, then url_800, the original, then image_url", async () => {
  const { shopImageUrl } = await import("./shopHomeModel");
  const image = { url_400: "a-400.jpg", url_800: "a-800.jpg", original_url: "a.jpg" };
  assert.equal(shopImageUrl(image, "card"), "a-400.jpg");
  assert.equal(shopImageUrl(image, "page"), "a-800.jpg");
  assert.equal(shopImageUrl({ ...image, url_400: null }, "card"), "a-800.jpg");
  assert.equal(shopImageUrl({ url_400: null, url_800: null, original_url: "a.jpg" }, "card", "old.jpg"), "a.jpg");
  assert.equal(shopImageUrl(null, "card", "old.jpg"), "old.jpg");
  assert.equal(shopImageUrl(undefined, "card", null), null);
  assert.equal(racketCardView(card({ image: { url_400: "c-400.jpg", url_800: null, original_url: "c.jpg" }, image_url: "c.jpg" })).imageUrl, "c-400.jpg");
});

test("card photos with a srcset: the card's image, else the old image_url", () => {
  const withImage = racketCardView(card({ image: { url_400: "c-400.jpg", url_800: "c-800.jpg", url_1600: "c-1600.jpg", original_url: null, alt: null, width: 800, height: 800 } }));
  assert.equal(withImage.image?.srcSet, "c-400.jpg 400w, c-800.jpg 800w");
  assert.deepEqual([withImage.image?.width, withImage.image?.height], [800, 800]);
  assert.equal(racketCardView(card({ image_url: "old.jpg" })).image?.src, "old.jpg");
  assert.equal(racketCardView(card({ image_url: "old.jpg" })).image?.srcSet, undefined);
  assert.equal(racketCardView(card()).image, null);
});
