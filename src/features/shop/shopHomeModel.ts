// What the shop home shows for each piece of /api/shop/home, kept out of the page so it can be
// tested: prices, the "Picked by" badge, out of stock, the restringing line and the seller line.
// Only Stringer's pick is shown as social proof (phase 1); no ratings, no "vs your racket".
import type { ShopRacketCard, ShopSeller, ShopService } from "../../api/shop";
import { vendorOpenStatus } from "../../restringing/vendorPage.js";

/** 23999 → "$239.99"; whole dollars stay whole: 24000 → "$240". */
export function formatShopPrice(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const value = Number(cents);
  if (!Number.isFinite(value)) return "";
  const dollars = value / 100;
  return `$${Number.isInteger(dollars) ? dollars.toString() : dollars.toFixed(2)}`;
}

export interface RacketCardView {
  slug: string;
  brand: string;
  name: string;
  imageUrl: string | null;
  /** "$239.99", or "from $229.99" when there's more than one weight to choose from. */
  priceLabel: string;
  weightsLabel: string | null;
  pickLabel: string | null;
  outOfStock: boolean;
}

export function racketCardView(card: ShopRacketCard): RacketCardView {
  const weights = Number(card.weights_count) || 0;
  const price = formatShopPrice(card.from_price_cents);
  const picker = String(card.picked_by || "").trim();
  return {
    slug: card.slug,
    brand: card.brand,
    name: card.name,
    imageUrl: card.image_url || null,
    priceLabel: weights > 1 ? `from ${price}` : price,
    weightsLabel: weights > 1 ? `${weights} weights` : null,
    pickLabel: card.is_stringers_pick ? (picker ? `Picked by ${picker}` : "Stringer's pick") : null,
    outOfStock: !card.in_stock,
  };
}

/** In stock first, then the API's order (brand, name). */
export function racketCards(cards: ShopRacketCard[] | null | undefined): RacketCardView[] {
  const views = (cards || []).map(racketCardView);
  return [...views.filter((view) => !view.outOfStock), ...views.filter((view) => view.outOfStock)];
}

/** "from $29.99 · ready tomorrow" for the restringing card; parts left out when unknown. */
export function serviceLine(service: ShopService, seller: ShopSeller | null): string {
  const parts: string[] = [];
  if (service.from_price_cents !== null && service.from_price_cents !== undefined) {
    parts.push(`from ${formatShopPrice(service.from_price_cents)}`);
  }
  const ready = seller?.ready_estimate?.label;
  if (ready) parts.push(ready);
  return parts.join(" · ");
}

/** The restringing service, if the shop offers it. */
export function restringService(services: ShopService[] | null | undefined): ShopService | null {
  return (services || []).find((service) => service.kind === "restring") || null;
}

/** "Mar Vista · Open now · until 8 PM" under the seller's name; parts left out when unknown. */
export function sellerLine(seller: ShopSeller, now: Date = new Date()): string {
  const parts: string[] = [];
  if (seller.neighborhood) parts.push(seller.neighborhood);
  const status = seller.timezone
    ? vendorOpenStatus(seller.hours, now, seller.timezone)
    : vendorOpenStatus(seller.hours, now);
  if (status?.label) parts.push(status.label);
  return parts.join(" · ");
}

/** Is this shop page's vendor the one the shop sells from? By id, else by the page's slug. */
export function isShopSeller(
  seller: Pick<ShopSeller, "id" | "slug"> | null | undefined,
  vendor: { id?: number | string | null } | null | undefined,
  pageSlug: string | null | undefined,
): boolean {
  if (!seller) return false;
  if (vendor?.id !== undefined && vendor?.id !== null && Number(vendor.id) === Number(seller.id)) return true;
  return Boolean(pageSlug) && String(pageSlug).toLowerCase() === String(seller.slug).toLowerCase();
}
