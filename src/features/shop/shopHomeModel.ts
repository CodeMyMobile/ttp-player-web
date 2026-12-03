// What the shop home shows for each piece of /api/shop/home, kept out of the page so it can be
// tested: prices, the "Picked by" badge, out of stock, the restringing line and the seller line.
// Only Stringer's pick is shown as social proof (phase 1); no ratings, no "vs your racket".
import type { ShopImage, ShopRacketCard, ShopSeller, ShopService } from "../../api/shop";
import { vendorOpenStatus } from "../../restringing/vendorPage.js";
import { shopImageView, type ShopImageView } from "./shopImages";

/** 23999 → "$239.99"; whole dollars stay whole: 24000 → "$240". */
export function formatShopPrice(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const value = Number(cents);
  if (!Number.isFinite(value)) return "";
  const dollars = value / 100;
  return `$${Number.isInteger(dollars) ? dollars.toString() : dollars.toFixed(2)}`;
}

/**
 * The URL to show for a product photo: a sized version when the API has made them (url_400 for a
 * card, url_800 for the product page, each falling back to the other), else the original upload,
 * else the old single image_url. Null when there's no photo at all.
 */
export function shopImageUrl(
  image: ShopImage | null | undefined,
  size: "card" | "page",
  fallback?: string | null,
): string | null {
  const pick = (value: unknown) => String(value ?? "").trim() || null;
  const sized = size === "card"
    ? pick(image?.url_400) || pick(image?.url_800)
    : pick(image?.url_800) || pick(image?.url_400);
  return sized || pick(image?.original_url) || pick(fallback);
}

export interface RacketCardView {
  slug: string;
  brand: string;
  name: string;
  imageUrl: string | null;
  /** The card's photo with its srcset (the API's `image`, else the old image_url); null with none. */
  image: ShopImageView | null;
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
    imageUrl: shopImageUrl(card.image, "card", card.image_url),
    image: shopImageView(card.image, "card", `${card.brand || ""} ${card.name || ""}`, card.image_url),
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

/**
 * "From $29.99 · ready tomorrow" for the "Need a restring?" row under the rackets: the API's
 * cheapest service tier and the seller's restringing turnaround label. Parts left out when unknown.
 */
export function serviceLine(service: ShopService, seller: ShopSeller | null): string {
  const parts: string[] = [];
  if (service.from_price_cents !== null && service.from_price_cents !== undefined) {
    parts.push(`From ${formatShopPrice(service.from_price_cents)}`);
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

/**
 * The pickup chip under the shop's title: "Pick up in Mar Vista · Open until 8 PM", or
 * "· Opens 8 AM" / "· Opens tomorrow 8 AM" when it's closed, on the shop's own clock. The shop is
 * where you pick up, so it's named by its neighbourhood (its name only when that's unknown).
 */
export function pickupChip(
  seller: Pick<ShopSeller, "name" | "neighborhood" | "hours" | "timezone">,
  now: Date = new Date(),
): string {
  const place = String(seller.neighborhood || "").trim();
  const head = place ? `Pick up in ${place}` : `Pick up at ${String(seller.name || "").trim() || "the shop"}`;
  const status = seller.timezone
    ? vendorOpenStatus(seller.hours, now, seller.timezone)
    : vendorOpenStatus(seller.hours, now);
  return status?.short ? `${head} · ${status.short}` : head;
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
