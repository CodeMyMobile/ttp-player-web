// Pure helpers for the redesigned restring entry page (VITE_RESTRING_V2): the "Order again"
// card, rebuilding an order from it, and the "Stringers near you" list.
import { formatShopDate, formatTension, itemStringName } from "./myOrders.js";
import { restringUnitPrice } from "./playerFlow.js";
import { vendorOpenStatus } from "./vendorPage.js";

const clean = (value) => String(value || "").trim();
const COMPLETED_STATUSES = ["picked_up", "fulfilled"];
const statusOf = (order) => clean(order?.fulfillment_status).toLowerCase();
const timeOf = (order) =>
  new Date(order?.picked_up_at || order?.fulfilled_at || order?.created_at || 0).getTime() || 0;

const isRestringItem = (item) => item?.item_type !== "custom" && item?.item_type !== "racket" && Boolean(item?.service_tier_id);

/**
 * The player's most recent picked-up restring: { order, item }, or null. "Most recent", not
 * "most frequent" (that's usualSetup), because the card offers to repeat the last job.
 */
export function lastRestring(orders) {
  let best = null;
  (Array.isArray(orders) ? orders : [])
    .filter((order) => COMPLETED_STATUSES.includes(statusOf(order)))
    .forEach((order) => {
      const item = (Array.isArray(order.items) ? order.items : []).find(isRestringItem);
      if (!item) return;
      const time = timeOf(order);
      if (!best || time > best.time) best = { order, item, time };
    });
  return best ? { order: best.order, item: best.item } : null;
}

/**
 * What the "Order again" card shows. The price is today's price, not what was paid last
 * time: that's what Reorder will charge. `catalog` is that shop's strings for the service:
 * a string it has priced costs labor plus the string; otherwise the service's price applies.
 * Null when the service no longer exists.
 */
export function orderAgainCard(entry, tiers, catalog = []) {
  if (!entry) return null;
  const { order, item } = entry;
  const tier = (Array.isArray(tiers) ? tiers : []).find((row) => Number(row.id) === Number(item.service_tier_id));
  if (!tier) return null;
  return {
    racket: clean(item.racket_make_model) || "Your racket",
    string: itemStringName(item),
    tension: item.advice_requested && !formatTension(item.tension_lbs_mains, item.tension_lbs_crosses)
      ? "Stringer’s choice tension"
      : formatTension(item.tension_lbs_mains, item.tension_lbs_crosses) || "Stringer’s choice tension",
    date: formatShopDate(order.picked_up_at || order.fulfilled_at || order.created_at),
    shop: clean(order.vendor_name),
    priceCents: restringUnitPrice(
      tier,
      (Array.isArray(catalog) ? catalog : []).find((row) => item.string_id != null && String(row.id) === String(item.string_id)) || null,
    ).unitCents,
    tierName: clean(tier.name),
  };
}

const tensionOf = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 40 && number <= 70 ? Math.round(number) : null;
};

/**
 * A new order's setup, rebuilt from a past item. `catalog` is the shop's current strings for
 * that service. `stocked` is false when the string it used isn't stocked any more: the player
 * then picks another string instead of going straight to checkout.
 */
export function reorderPlan({ item, tier, catalog = [] }) {
  const own = tier?.string_category == null && !tier?.string_composition;
  const preset = Boolean(tier?.string_composition);
  const mains = tensionOf(item?.tension_lbs_mains);
  const crosses = tensionOf(item?.tension_lbs_crosses);
  const base = {
    tierId: tier?.id ?? null,
    racketMakeModel: clean(item?.racket_make_model),
    adviceRequested: Boolean(item?.advice_requested) && mains === null,
    tensionMains: mains ?? (tier?.string_category?.includes("poly") ? 50 : 54),
    tensionCrosses: crosses ?? mains ?? (tier?.string_category?.includes("poly") ? 50 : 54),
    splitTension: mains !== null && crosses !== null && mains !== crosses,
    stringId: "",
    gauge: clean(item?.gauge),
    ownString: "",
    customString: "",
    stocked: true,
  };
  if (preset) return { ...base, gauge: "" };
  if (own) return { ...base, ownString: clean(item?.own_string_text), stocked: Boolean(clean(item?.own_string_text)) };
  if (!item?.string_id && clean(item?.custom_string_text)) {
    return { ...base, stringId: "other", customString: clean(item.custom_string_text) };
  }
  const row = (Array.isArray(catalog) ? catalog : []).find((string) => Number(string.id) === Number(item?.string_id));
  if (!row || row.in_stock === false) return { ...base, stringId: "", stocked: false };
  return { ...base, stringId: String(row.id) };
}

/**
 * Shops for "Stringers near you": within the player's radius when we know where they are,
 * nearest first; every shop when we don't (no distances to filter on).
 */
export function nearbyStringers(vendors, radiusMiles) {
  const rows = Array.isArray(vendors) ? vendors : [];
  const radius = Number(radiusMiles);
  const hasDistances = rows.some((vendor) => Number.isFinite(Number(vendor?.distance_miles)) && vendor?.distance_miles !== null);
  if (!hasDistances || !Number.isFinite(radius) || radius <= 0) return rows;
  return rows.filter((vendor) => vendor?.distance_miles !== null && Number(vendor.distance_miles) <= radius);
}

const NEAREST_FALLBACK = 3;

/**
 * What "Stringers near you" shows, and why:
 * - "all": we don't know where the player is, so every shop (and a prompt to set a location);
 * - "nearby": the shops within their radius;
 * - "nearest": none within it, so the closest few with their distance, rather than nothing;
 * - "none": no shops at all.
 */
export function stringerListing(vendors, { hasLocation, radiusMiles }) {
  const rows = Array.isArray(vendors) ? vendors : [];
  if (!rows.length) return { mode: "none", vendors: [] };
  if (!hasLocation) return { mode: "all", vendors: rows };
  const nearby = nearbyStringers(rows, radiusMiles);
  if (nearby.length) return { mode: "nearby", vendors: nearby };
  const nearest = rows
    .filter((vendor) => vendor?.distance_miles !== null && Number.isFinite(Number(vendor?.distance_miles)))
    .sort((left, right) => Number(left.distance_miles) - Number(right.distance_miles))
    .slice(0, NEAREST_FALLBACK);
  return { mode: "nearest", vendors: nearest };
}

/**
 * A shop's tags, only from what we know about it: turnaround, strings in stock, whether it
 * restrings a string you bring, and whether it's open right now.
 */
export function stringerTags(vendor, { stringCount = null, takesOwnString = false, now = new Date() } = {}) {
  const tags = [];
  const days = Number(vendor?.turnaround_days);
  if (Number.isFinite(days) && days > 0) tags.push(`${days}-day turnaround`);
  if (Number(stringCount) > 0) tags.push(`${stringCount} string${Number(stringCount) === 1 ? "" : "s"} in stock`);
  if (takesOwnString) tags.push("Bring your own string");
  const open = vendorOpenStatus(vendor?.hours, now);
  if (open?.isOpen) tags.push("Open now");
  return tags;
}

/** "2.4 mi", or "" without a distance. */
export const distanceLabel = (vendor) => {
  const miles = Number(vendor?.distance_miles);
  return vendor?.distance_miles !== null && vendor?.distance_miles !== undefined && Number.isFinite(miles)
    ? `${miles.toFixed(1)} mi`
    : "";
};

// ----- Restring page: header, in-progress status, Restring again -----------------------

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const dollars = (cents) => {
  const value = Number(cents) || 0;
  return value % 100 === 0 ? `$${value / 100}` : `$${(value / 100).toFixed(2)}`;
};

/**
 * The header's points line from their Garage wallet: "192 points · $5 off ready to use", or
 * "45 points · 55 more to $5 off". Null without points (the page says what it's for instead).
 */
export function headerPointsLine(wallet) {
  const points = Number(wallet?.points) || 0;
  if (points <= 0) return null;
  const ready = Number(wallet?.redeemable_cents) || 0;
  if (ready > 0) return `${plural(points, "point")} · ${dollars(ready)} off ready to use`;
  const toNext = Number(wallet?.points_to_next_reward) || 0;
  const block = Number(wallet?.redeem_block_cents) || 0;
  return toNext > 0 && block > 0 ? `${plural(points, "point")} · ${toNext} more to ${dollars(block)} off` : plural(points, "point");
}

// Names that aren't a racket: typed to get past the field, or test data.
const PLACEHOLDER_RACKET = /^(test(ing)?|racket|my racket|n\/?a|none|x+|-+|\.+|\?+)$/i;

/**
 * The racket's name for the page: their saved racket's name (player_rackets) when the order
 * is linked to one, else the name typed on the order unless it's a placeholder ("Test"),
 * else "Your racket".
 */
export function racketDisplayName(item, rackets = []) {
  const saved = (Array.isArray(rackets) ? rackets : []).find(
    (row) => item?.player_racket_id != null && String(row.id) === String(item.player_racket_id),
  );
  if (clean(saved?.display_name)) return clean(saved.display_name);
  const typed = clean(item?.racket_make_model);
  return typed && !PLACEHOLDER_RACKET.test(typed) ? typed : "Your racket";
}

const racketKey = (value) => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const sameRacket = (item, racket) => {
  if (!racket) return true;
  if (item?.player_racket_id != null) return String(item.player_racket_id) === String(racket.id);
  return Boolean(racketKey(racket.display_name)) && racketKey(item?.racket_make_model) === racketKey(racket.display_name);
};

/** The newest picked-up restring of this saved racket ({ order, item }), or of any racket without one. */
export function lastRestringOf(orders, racket = null) {
  let best = null;
  (Array.isArray(orders) ? orders : [])
    .filter((order) => COMPLETED_STATUSES.includes(statusOf(order)))
    .forEach((order) => {
      const item = (Array.isArray(order.items) ? order.items : []).find((row) => isRestringItem(row) && sameRacket(row, racket));
      if (!item) return;
      const time = timeOf(order);
      if (!best || time > best.time) best = { order, item, time };
    });
  return best ? { order: best.order, item: best.item } : null;
}

/** "Head Syn Gut 16 · 54 lbs": the string, its gauge and the tension. */
export function stringSetupLine(item) {
  const gauge = clean(item?.gauge);
  const name = [itemStringName(item), item?.crosses_string_name ? "" : gauge].filter(Boolean).join(" ");
  const tension = formatTension(item?.tension_lbs_mains, item?.tension_lbs_crosses) || "stringer’s tension";
  return `${name} · ${tension}`;
}

/** Today's price with the points they could use on it, by checkout's rules; null when none fit. */
export function priceWithPointsCents(priceCents, wallet) {
  const price = Number(priceCents) || 0;
  const block = Number(wallet?.redeem_block_cents) || 0;
  const blockPoints = Math.max(1, Number(wallet?.redeem_block_points) || 100);
  if (!wallet || block <= 0 || price <= 0) return null;
  const blocks = Math.min(Math.floor((Number(wallet.redeemable_points) || 0) / blockPoints), Math.floor(price / block));
  return blocks > 0 ? price - blocks * block : null;
}

const ACTIVE = ["pending", "dropped_off", "in_progress", "ready_for_pickup"];
const RANK = { ready_for_pickup: 0, in_progress: 1, dropped_off: 1, pending: 2 };

/**
 * Restrings not collected yet, for the top of the page: ready ones first, then newest. Each
 * is { id, tone: "green" | "neutral", title, detail }. Racket purchases aren't restrings.
 */
export function restringStatusRows(orders, rackets = [], estimateReady = () => null) {
  return (Array.isArray(orders) ? orders : [])
    .filter((order) => ACTIVE.includes(statusOf(order)))
    .map((order) => ({ order, item: (Array.isArray(order.items) ? order.items : []).find(isRestringItem) }))
    .filter(({ item }) => Boolean(item))
    .sort((a, b) => RANK[statusOf(a.order)] - RANK[statusOf(b.order)] || timeOf(b.order) - timeOf(a.order))
    .map(({ order, item }) => {
      const status = statusOf(order);
      const racket = racketDisplayName(item, rackets);
      const shop = clean(order.vendor_name);
      if (status === "ready_for_pickup") {
        return { id: order.id, tone: "green", title: "Ready to pick up", detail: [racket, shop].filter(Boolean).join(" · ") };
      }
      if (status === "pending") {
        return { id: order.id, tone: "neutral", title: "Drop off your racket", detail: [racket, shop].filter(Boolean).join(" · ") };
      }
      const ready = estimateReady(order);
      return { id: order.id, tone: "neutral", title: "Being strung", detail: [ready ? `ready ${ready}` : "", racket].filter(Boolean).join(" · ") };
    });
}

// ----- Restring page: the stringer card ------------------------------------------------

/**
 * Where the shop is, briefly: the neighbourhood it set ("Mar Vista"), else the city from its
 * address ("Los Angeles"), else "".
 */
export function shopArea(vendor) {
  const set = clean(vendor?.neighborhood);
  if (set) return set;
  const parts = clean(vendor?.address).replace(/,\s*USA$/i, "").split(",").map((part) => part.trim()).filter(Boolean);
  return parts.length >= 3 ? parts[parts.length - 2] : "";
}

/** "Mar Vista · 0.5 mi · 5.0 ★": area, distance and Google rating, each only when known. */
export function shopCardLine(vendor, rating = null) {
  const stars = Number(rating);
  return [shopArea(vendor), distanceLabel(vendor), Number.isFinite(stars) && stars > 0 ? `${stars.toFixed(1)}\u00a0★` : ""]
    .filter(Boolean)
    .join(" · ");
}

/**
 * At most two chips: open or closed with the hours ("Open until 8 PM", green; "Opens 9 AM"),
 * and the turnaround ("Ready in 1 day"). Each { label, tone }.
 */
export function shopCardChips(vendor, now = new Date()) {
  const chips = [];
  const open = vendorOpenStatus(vendor?.hours, now);
  if (open?.short) chips.push({ label: open.short, tone: open.isOpen ? "green" : "neutral" });
  const days = Number(vendor?.turnaround_days);
  if (vendor?.turnaround_days !== null && vendor?.turnaround_days !== undefined && Number.isFinite(days) && days >= 0) {
    chips.push({ label: days === 0 ? "Ready same day" : `Ready in ${days} day${days === 1 ? "" : "s"}`, tone: "neutral" });
  }
  return chips.slice(0, 2);
}
