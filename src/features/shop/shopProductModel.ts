// What the racket page (/shop/p/:slug) shows for /api/shop/products/:slug, kept out of the page
// so it can be tested: which weight and grip are chosen (and kept in the link), what's out of
// stock, the specs, points and the Buy button. Phase 1: the shop is named as the seller, the only
// social proof is Stringer's pick, and stringing labor is free (the string is chosen at checkout).
import type { ShopGrip, ShopProduct, ShopSeller, ShopWeight } from "../../api/shop";
import { unstrungAvailable } from "./shopCheckoutModel";
import { formatShopPrice } from "./shopHomeModel";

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

/** "Collect at The Tennis Garage · ready tomorrow". */
export function collectLine(seller: Pick<ShopSeller, "name" | "ready_estimate">): string {
  const ready = clean(seller.ready_estimate?.label);
  return ready ? `Collect at ${seller.name} · ${ready}` : `Collect at ${seller.name}`;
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

/** Under the price in the buy bar: what's added at checkout. Unstrung adds tax only. */
export function buyBarNote(stringing: ShopProduct["stringing"]): string {
  return unstrungAvailable(stringing)
    ? "Plus tax, and your string if you want it strung"
    : "Plus your string and tax at checkout";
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
