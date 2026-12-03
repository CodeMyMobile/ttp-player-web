// How a shop product photo is put on the page (ttp-api #536): the sized versions as a srcset, the
// sizes the layout shows it at, its real width and height (so nothing jumps while it loads) and
// its alt text. Kept out of the pages so it can be tested.
import type { ShopImage } from "../../api/shop";

/** Where the photo is shown: a racket card on the shop home, or the racket's own page. */
export type ShopImageUse = "card" | "page";

export interface ShopImageView {
  src: string;
  /** "…/400.webp 400w, …/800.webp 800w"; undefined when there are no sized versions. */
  srcSet: string | undefined;
  sizes: string | undefined;
  width: number | undefined;
  height: number | undefined;
  alt: string;
}

/**
 * How wide a card's photo is drawn (ShopHomePage.css): two cards a row on phones, three from
 * 720px, four from 960px where the page stops growing; less the card's padding and the photo's
 * inset (about 42px). At 390px that's about 131px, so a 2x phone takes the 400 version.
 */
export const CARD_SIZES = "(min-width: 960px) 178px, (min-width: 720px) calc(33vw - 63px), calc(50vw - 64px)";

/**
 * How wide the product photo is drawn (ShopProductPage.css): the page's width on phones and
 * tablets, half of it from 860px (two columns), 406px once the page stops growing at 960px; less
 * the 20px inset each side. At 390px that's 316px, so a 2x phone takes the 800 version.
 */
export const PAGE_SIZES = "(min-width: 960px) 406px, (min-width: 860px) calc(50vw - 74px), calc(100vw - 74px)";

/** The versions each use picks from: small ones for cards, big ones for the product page. */
const VERSIONS: Record<ShopImageUse, Array<{ key: "url_400" | "url_800" | "url_1600"; size: number }>> = {
  card: [{ key: "url_400", size: 400 }, { key: "url_800", size: 800 }],
  page: [{ key: "url_800", size: 800 }, { key: "url_1600", size: 1600 }],
};

const text = (value: unknown) => String(value ?? "").trim();
const positive = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : undefined;
};

/**
 * One photo as { src, srcSet, sizes, width, height, alt }, or null when it has no URL at all.
 * - srcSet: the use's versions that exist, skipping nulls and URLs already listed. The API never
 *   upscales (an 800px original's "1600" version is 800px wide), so with the original's width
 *   known a version is described at no more than that width, and one that adds no new width is
 *   left out.
 * - src: url_800, else url_400 (else url_1600), else the original (the fallback entry), else `fallbackUrl`.
 * - alt: the shop's alt text, else `fallbackAlt` ("{brand} {name}").
 */
export function shopImageView(
  image: Partial<ShopImage> | null | undefined,
  use: ShopImageUse,
  fallbackAlt: string,
  fallbackUrl?: string | null,
): ShopImageView | null {
  const src = text(image?.url_800) || text(image?.url_400) || text(image?.url_1600) || text(image?.original_url) || text(fallbackUrl);
  if (!src) return null;

  const width = positive(image?.width);
  const height = positive(image?.height);
  const urls = new Set<string>();
  const widths = new Set<number>();
  const candidates: string[] = [];
  for (const { key, size } of VERSIONS[use]) {
    const url = text(image?.[key]);
    if (!url || urls.has(url)) continue;
    const drawn = width ? Math.min(size, width) : size;
    if (widths.has(drawn)) continue;
    urls.add(url);
    widths.add(drawn);
    candidates.push(`${url} ${drawn}w`);
  }

  return {
    src,
    srcSet: candidates.length ? candidates.join(", ") : undefined,
    sizes: candidates.length ? (use === "card" ? CARD_SIZES : PAGE_SIZES) : undefined,
    width: width && height ? width : undefined,
    height: width && height ? height : undefined,
    alt: text(image?.alt) || text(fallbackAlt),
  };
}

/** A photo with any URL to show (the API's fallback entry can come with none). */
export function hasImageUrl(image: Partial<ShopImage> | null | undefined): boolean {
  return Boolean(text(image?.url_400) || text(image?.url_800) || text(image?.url_1600) || text(image?.original_url));
}
