// Rackets on a shop's page (VITE_SHOP_RACKETS): the shop's rackets listed for players,
// grouped into models, and what the racket page needs to sell one with or without strings.
// Pure: no fetching, no React. Cost and coach earnings never reach the player (the API
// doesn't send them).
import {
  bookingCheckoutItem,
  bookingSummary,
  chosenString,
  lastSetupForRacket,
} from "../booking/bookingModel.js";

const clean = (value) => String(value ?? "").trim();

/** "solinco-blackout-v2": a model's address on the shop's page. */
export const modelKey = (brand, name) =>
  `${clean(brand)} ${clean(name)}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const gramsOf = (racket) => {
  const match = clean(racket?.specs?.unstrung_weight_g).match(/\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
};

/** "285 g" from the racket's unstrung weight; its name when there isn't one. */
export const weightLabel = (racket) => {
  const grams = gramsOf(racket);
  return grams !== null ? `${grams} g` : clean(racket?.name);
};

/** "Head 100 · 16x19": what players compare rackets on. */
export const specLine = (racket) => {
  const specs = racket?.specs || {};
  return [
    clean(specs.head_size_sq_in) ? `Head ${clean(specs.head_size_sq_in)}` : null,
    clean(specs.string_pattern) || null,
  ].filter(Boolean).join(" · ");
};

const headSize = (racket) => clean(racket?.specs?.head_size_sq_in) || null;

/**
 * The shop's rackets as models: products sharing a model group are one model with each
 * product as a weight option (lightest first); any other product is a model of its own.
 * A model shows from its lowest price, and the points that price earns.
 */
export const groupRacketModels = (rackets) => {
  const groups = new Map();
  (Array.isArray(rackets) ? rackets : []).forEach((racket) => {
    if (!racket || !racket.id) return;
    const name = clean(racket.model_group) || clean(racket.name);
    const key = modelKey(racket.brand, name);
    if (!key) return;
    if (!groups.has(key)) groups.set(key, { key, brand: clean(racket.brand), name, variants: [] });
    groups.get(key).variants.push(racket);
  });
  return [...groups.values()]
    .map((model) => {
      const variants = [...model.variants].sort(
        (a, b) => (gramsOf(a) ?? Infinity) - (gramsOf(b) ?? Infinity) || Number(a.price_cents) - Number(b.price_cents),
      );
      const cheapest = variants.reduce((low, racket) => (Number(racket.price_cents) < Number(low.price_cents) ? racket : low), variants[0]);
      return {
        ...model,
        variants,
        imageUrl: (variants.find((racket) => racket.image_url) || {}).image_url || null,
        fromCents: Number(cheapest.price_cents),
        // "from" only when the weights cost different amounts.
        priceVaries: variants.some((racket) => Number(racket.price_cents) !== Number(cheapest.price_cents)),
        pointsToEarn: Number(cheapest.points_to_earn) || 0,
        specLine: specLine(variants[0]),
        headSize: headSize(variants[0]),
      };
    })
    .sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
};

/** Filter chips: "All" plus each head size, when the shop sells more than one. */
export const modelChips = (models) => {
  const sizes = [...new Set((models || []).map((model) => model.headSize).filter(Boolean))]
    .sort((a, b) => Number(a) - Number(b));
  return sizes.length > 1 ? [{ key: "all", label: "All" }, ...sizes.map((size) => ({ key: size, label: `Head ${size}` }))] : [];
};

export const filterModels = (models, chip) =>
  !chip || chip === "all" ? models : (models || []).filter((model) => model.headSize === chip);

/** The racket's grips, each with whether the shop has marked it out. */
export const gripOptions = (racket) => {
  const out = new Set((racket?.unavailable_grips || []).map(String));
  return (racket?.grip_sizes || []).map((size) => ({ size: String(size), out: out.has(String(size)) }));
};

/** The first grip that isn't out, or null when they all are. */
export const firstOpenGrip = (racket) => (gripOptions(racket).find((grip) => !grip.out) || {}).size || null;

/**
 * What the player last had strung at this shop, as booking choices, for "Strung to your
 * spec": the newest restring with one of the shop's strings that can be booked again as it
 * was. Null when there isn't one (own string, a hybrid, or a string the shop no longer has).
 */
export const lastShopSetup = (orders, { vendorId, tiers, catalog }) => {
  const restrings = [];
  (Array.isArray(orders) ? orders : []).forEach((order) => {
    if (!order || Number(order.vendor_id) !== Number(vendorId) || order.cancelled_at) return;
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      if ((item?.item_type || "restring") !== "restring" || !item.string_id) return;
      restrings.push({ item, at: new Date(order.created_at || 0).getTime(), orderId: Number(order.id) || 0 });
    });
  });
  restrings.sort((a, b) => b.at - a.at || b.orderId - a.orderId);
  for (const { item } of restrings) {
    const setup = lastSetupForRacket(orders, {
      vendorId,
      racketId: item.player_racket_id || null,
      racketName: item.racket_make_model,
      tiers,
      catalog,
    });
    if (setup && !setup.ownString && !setup.hybrid && Number(setup.stringId) === Number(item.string_id)) return setup;
  }
  return null;
};

/**
 * Stringing a new racket: labor is free, so the player pays for the string only. Null when
 * the shop hasn't priced the string.
 */
export const strungPriceCents = (setup, catalog) => {
  const string = chosenString(setup, catalog);
  const price = string?.string_price_cents;
  return price === null || price === undefined || price === "" ? null : Number(price);
};

/** "Hyper-G 17 · 52 lbs". */
export const strungLabel = (setup, catalog) => bookingSummary(setup, { catalog });

/** "Solinco Blackout V2 285": the racket as the order and the stringer see it. */
export const racketFullName = (racket) => [clean(racket?.brand), clean(racket?.name)].filter(Boolean).join(" ");

/**
 * The checkout's items: the racket in a grip, and its string job when strung (for the new
 * racket, labor free; the API prices it).
 */
export const racketCheckoutItems = ({ racket, grip, strung = null, tiers, catalog }) => {
  const items = [{ item_type: "racket", racket_product_id: Number(racket.id), grip_size: grip }];
  if (!strung) return items;
  const job = bookingCheckoutItem({ ...strung, racketId: null, racketName: racketFullName(racket) }, { tiers, catalog });
  if (!job) return items;
  return [...items, { ...job, item_type: "restring" }];
};

/**
 * The points this purchase earns, at the rate the racket's own points show (the shop's
 * points per dollar): the racket plus the string, before tax.
 */
export const purchasePoints = (racket, stringCents = 0) => {
  const racketPoints = Number(racket?.points_to_earn) || 0;
  const dollars = Math.floor(Number(racket?.price_cents || 0) / 100);
  if (!racketPoints || !dollars) return 0;
  const perDollar = racketPoints / dollars;
  return Math.floor((Number(racket.price_cents) + Number(stringCents || 0)) / 100) * perDollar;
};
