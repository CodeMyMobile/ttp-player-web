// What the racket page (/shop/p/:slug) shows for /api/shop/products/:slug, kept out of the page
// so it can be tested: which weight and grip are chosen (and kept in the link), what's out of
// stock, the specs, points and the Buy button. Phase 1: the shop is named as the seller, the only
// social proof is Stringer's pick, and stringing labor is free (the string is chosen at checkout).
import type { ShopGrip, ShopProduct, ShopSeller, ShopStringOption, ShopWeight } from "../../api/shop";
import { parseVendorHours, vendorOpenStatus } from "../../restringing/vendorPage.js";
import { NO_STRING, UNSTRUNG, chooseString, findString, unstrungAvailable, type StringChoice } from "./shopCheckoutModel";
import { formatShopPrice } from "./shopHomeModel";
import { hasImageUrl, shopImageView, type ShopImageView } from "./shopImages";

export interface ShopSelection {
  /** racket_product_id of the chosen weight. */
  weightId: number | null;
  grip: string | null;
}

const clean = (value: unknown) => String(value ?? "").trim();

/** "?w=12&g=4 1/4" → { weightId: 12, grip: "4 1/4" }; anything unreadable → null. */
export function parseSelection(search: string | URLSearchParams | null | undefined): ShopSelection {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search || "");
  const w = Number(params.get("w"));
  const grip = clean(params.get("g"));
  return { weightId: Number.isInteger(w) && w > 0 ? w : null, grip: grip || null };
}

/** The selection as a query string ("w=12&g=4+1%2F4"), empty parts left out. */
export function serializeSelection(selection: ShopSelection): string {
  const params = new URLSearchParams();
  if (selection.weightId) params.set("w", String(selection.weightId));
  if (selection.weightId && selection.grip) params.set("g", selection.grip);
  return params.toString();
}

export function findWeight(weights: ShopWeight[] | null | undefined, weightId: number | null): ShopWeight | null {
  if (!weightId) return null;
  return (weights || []).find((weight) => Number(weight.racket_product_id) === Number(weightId)) || null;
}

/** The grip picked for you: only when exactly one grip of this weight is in stock. */
export function defaultGrip(weight: ShopWeight | null): string | null {
  const open = (weight?.grips || []).filter((grip) => grip.in_stock);
  return open.length === 1 ? open[0].grip_size : null;
}

/** The lightest weight that's in stock (the API lists weights lightest first). */
export function defaultWeight(weights: ShopWeight[] | null | undefined): ShopWeight | null {
  return (weights || []).find((weight) => weight.in_stock) || null;
}

/**
 * The selection to show: the link's choice when it's still buyable, otherwise the defaults.
 * A weight that's out of stock, or a grip that's out (or not offered), is never selected.
 */
export function resolveSelection(weights: ShopWeight[] | null | undefined, requested: ShopSelection): ShopSelection {
  const asked = findWeight(weights, requested.weightId);
  const weight = asked && asked.in_stock ? asked : defaultWeight(weights);
  if (!weight) return { weightId: null, grip: null };
  const askedGrip = (weight.grips || []).find((grip) => grip.grip_size === requested.grip && grip.in_stock);
  return { weightId: weight.racket_product_id, grip: askedGrip ? askedGrip.grip_size : defaultGrip(weight) };
}

/** "285 g", or "Standard" when the shop didn't give a weight. */
export function weightLabel(weight: ShopWeight): string {
  return weight.weight_g ? `${weight.weight_g} g` : "Standard";
}

/** Under a grip chip: "Out of stock", "Only a few left", or nothing. */
export function gripNote(grip: ShopGrip): string | null {
  if (!grip.in_stock) return "Out of stock";
  if (grip.low_stock) return "Only a few left";
  return null;
}

const SPEC_ROWS: Array<{ key: string; label: string; unit?: string }> = [
  { key: "head_size_sq_in", label: "Head size", unit: "sq in" },
  { key: "length_in", label: "Length", unit: "in" },
  { key: "unstrung_weight_g", label: "Unstrung weight", unit: "g" },
  { key: "strung_weight_g", label: "Strung weight", unit: "g" },
  { key: "balance", label: "Balance" },
  { key: "swingweight", label: "Swingweight" },
  { key: "string_pattern", label: "String pattern" },
  { key: "beam_mm", label: "Beam", unit: "mm" },
  { key: "stiffness_ra", label: "Stiffness", unit: "RA" },
];

/** A unit is added only to a bare number ("100" → "100 sq in"; "300 g" stays as it is). */
function withUnit(value: unknown, unit?: string): string {
  const text = clean(value);
  return unit && /^\d+(\.\d+)?$/.test(text) ? `${text} ${unit}` : text;
}

/** Spec rows for the chosen weight: what every weight shares, then the weight's own values. */
export function specRows(
  shared: Record<string, string | number> | null | undefined,
  weight: ShopWeight | null,
): Array<{ label: string; value: string }> {
  const specs: Record<string, unknown> = { ...(shared || {}), ...(weight?.specs || {}) };
  return SPEC_ROWS.filter((row) => clean(specs[row.key])).map((row) => ({
    label: row.label,
    value: withUnit(specs[row.key], row.unit),
  }));
}

/** "Earn 240 points (about $12)"; the dollar part only when the shop's point value is known. */
export function pointsLabel(points: number | null | undefined, seller: Pick<ShopSeller, "points"> | null): string | null {
  const count = Number(points);
  if (!Number.isFinite(count) || count <= 0) return null;
  const valueCents = Number(seller?.points?.point_value_cents);
  const about = Number.isFinite(valueCents) && valueCents > 0 ? ` (about ${formatShopPrice(Math.floor(count * valueCents))})` : "";
  return `Earn ${count} points${about}`;
}

// ---- Shop V1 mobile polish (ttp-api #536) ----

/**
 * The racket's photos on its page, in the API's order. They belong to the catalogue racket, not the
 * weight, so choosing another weight keeps them; the weight's own image_url (then the product's)
 * is used only when the racket has no photos at all. Empty when there's nothing to show.
 */
export function galleryImages(
  data: Pick<ShopProduct, "product"> | null | undefined,
  weight: Pick<ShopWeight, "image_url"> | null,
): ShopImageView[] {
  const product = data?.product;
  const alt = `${product?.brand || ""} ${product?.name || ""}`;
  const images = (Array.isArray(product?.images) ? product!.images : []).filter(hasImageUrl);
  if (images.length) {
    return images.map((image) => shopImageView(image, "page", alt)).filter((view): view is ShopImageView => Boolean(view));
  }
  const single = shopImageView(null, "page", alt, weight?.image_url || product?.image_url || null);
  return single ? [single] : [];
}

/**
 * The string the drawer starts on when the player hasn't chosen one: the weight's
 * preselect_string_id when it's one of the strings on offer, Unstrung when the API says null (and
 * the racket can be bought unstrung), otherwise nothing (the picker asks).
 */
export function preselectChoice(
  weight: Pick<ShopWeight, "preselect_string_id"> | null,
  options: ShopStringOption[],
  canBuyUnstrung: boolean,
): StringChoice {
  const id = weight?.preselect_string_id;
  const option = id === null || id === undefined ? null : findString(options, Number(id));
  if (option) return chooseString(option);
  if ((id === null || id === undefined) && canBuyUnstrung) return { ...UNSTRUNG };
  return { ...NO_STRING };
}

/** A choice the player made (or the link carried): a string or Unstrung. Otherwise it's the preselect's to fill. */
export function hasChoice(choice: StringChoice): boolean {
  return Boolean(choice.unstrung) || Boolean(choice.stringId);
}

/** The choice to use: the player's (or the link's) when there is one, else the weight's preselect. */
export function effectiveChoice(
  chosen: StringChoice,
  weight: Pick<ShopWeight, "preselect_string_id"> | null,
  options: ShopStringOption[],
  canBuyUnstrung: boolean,
): StringChoice {
  return hasChoice(chosen) ? chosen : preselectChoice(weight, options, canBuyUnstrung);
}

/**
 * When it's ready, as the API words it (never worked out here): strung → product.ready.strung;
 * unstrung → the chosen grip's own label, else product.ready.unstrung. Null when the API has none.
 */
export function readyLabel(
  product: Pick<ShopProduct["product"], "ready"> | null | undefined,
  grip: Pick<ShopGrip, "ready"> | null | undefined,
  strung: boolean,
): string | null {
  if (strung) return clean(product?.ready?.strung) || null;
  return clean(grip?.ready) || clean(product?.ready?.unstrung) || null;
}

/** The chosen grip of the chosen weight, or null. */
export function findGrip(weight: Pick<ShopWeight, "grips"> | null, grip: string | null): ShopGrip | null {
  if (!weight || !grip) return null;
  return (weight.grips || []).find((row) => row.grip_size === grip) || null;
}

export interface StockLine {
  text: string;
  tone: "ok" | "low" | "out";
}

/** "In stock in 4 1/4", "Only 1–2 left in 4 1/4", or "Not in this grip — choose another". Null with no grip chosen. */
export function stockLine(grip: Pick<ShopGrip, "grip_size" | "in_stock" | "low_stock"> | null | undefined): StockLine | null {
  if (!grip) return null;
  if (!grip.in_stock) return { text: "Not in this grip — choose another", tone: "out" };
  if (grip.low_stock) return { text: `Only 1–2 left in ${grip.grip_size}`, tone: "low" };
  return { text: `In stock in ${grip.grip_size}`, tone: "ok" };
}

export interface LatLng {
  lat: number;
  lng: number;
}

const coordinate = (value: unknown, limit: number): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && Math.abs(parsed) <= limit ? parsed : null;
};

/** { lat, lng } when both are real coordinates, else null. */
export function toLatLng(value: { lat?: unknown; lng?: unknown } | null | undefined): LatLng | null {
  const lat = coordinate(value?.lat, 90);
  const lng = coordinate(value?.lng, 180);
  return lat === null || lng === null ? null : { lat, lng };
}

/** The key match play keeps the player's chosen location under (src/play-dates/TennisMatchApp.jsx). */
export const PLAYER_LOCATION_KEY = "matchLocationFilter";

/** The player's stored location ({ label, lat, lng } JSON), or null when there's none or it's unreadable. */
export function storedPlayerLocation(storage: Pick<Storage, "getItem"> | null | undefined): LatLng | null {
  try {
    const raw = storage?.getItem(PLAYER_LOCATION_KEY);
    return raw ? toLatLng(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Great-circle distance in miles. */
export function distanceMiles(from: LatLng, to: LatLng): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(to.lat - from.lat);
  const dLng = rad(to.lng - from.lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** "2.3 mi" (one decimal under 10, whole miles from 10); null when either end is unknown. */
export function distanceLabel(from: LatLng | null, to: LatLng | null): string | null {
  if (!from || !to) return null;
  const miles = distanceMiles(from, to);
  if (!Number.isFinite(miles)) return null;
  if (miles < 10) return `${Math.max(0.1, Math.round(miles * 10) / 10).toFixed(1)} mi`;
  return `${Math.round(miles)} mi`;
}

/** "The Tennis Garage · Mar Vista · 2.3 mi", parts left out when unknown. */
export function pickupPlaceLine(seller: Pick<ShopSeller, "name" | "neighborhood">, distance: string | null): string {
  return [clean(seller.name), clean(seller.neighborhood), clean(distance)].filter(Boolean).join(" · ");
}

/** Today's hours on the shop's clock: "Open today 8 AM – 8 PM", "Closed today"; null with no hours. */
export function todayHoursLine(seller: Pick<ShopSeller, "hours" | "timezone">, now: Date = new Date()): string | null {
  const status = seller.timezone ? vendorOpenStatus(seller.hours, now, seller.timezone) : vendorOpenStatus(seller.hours, now);
  const days = parseVendorHours(seller.hours);
  if (!status || !days) return null;
  const today = days.find((day: { key: string }) => day.key === status.todayKey);
  if (!today) return null;
  return today.closed ? "Closed today" : `Open today ${today.text}`;
}

/** The buy bar's line: "Ready tomorrow · pick up in Mar Vista"; parts left out when unknown. */
export function buyBarLine(ready: string | null, neighborhood: string | null | undefined): string {
  const place = clean(neighborhood);
  const where = place ? `pick up in ${place}` : "";
  if (ready && where) return `${ready} · ${where}`;
  if (ready) return ready;
  return where ? `${where.charAt(0).toUpperCase()}${where.slice(1)}` : "";
}

/**
 * The stringing perk: every racket is strung free with a string chosen at checkout, or, when the
 * API offers it (ttp-api #532), it can be bought unstrung. An older API → no unstrung copy.
 */
export function stringingPerk(stringing: ShopProduct["stringing"]): { title: string; detail: string } {
  if (unstrungAvailable(stringing)) {
    return { title: "Free stringing labor", detail: "Choose your string at checkout, or buy it unstrung" };
  }
  return { title: "Free stringing labor", detail: "You choose the string at checkout" };
}

export interface BuyButton {
  label: string;
  enabled: boolean;
  /** Why it's off, shown next to it. */
  hint: string | null;
}

/** "Buy · $239.99", on only once a weight and a grip are chosen. */
export function buyButton(product: ShopProduct | null, selection: ShopSelection): BuyButton {
  const weight = findWeight(product?.weights, selection.weightId);
  if (!weight) {
    const anyInStock = (product?.weights || []).some((item) => item.in_stock);
    return { label: "Buy", enabled: false, hint: anyInStock ? "Choose a weight" : "Out of stock" };
  }
  const label = `Buy · ${formatShopPrice(weight.price_cents)}`;
  if (!selection.grip) return { label, enabled: false, hint: "Choose a grip size" };
  return { label, enabled: true, hint: null };
}

/** Is this error the API's "no such racket" (404 product_not_found)? */
export function isNotFound(error: unknown): boolean {
  return Number((error as { status?: number } | null)?.status) === 404;
}
