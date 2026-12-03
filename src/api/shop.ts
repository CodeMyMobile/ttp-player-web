import { request } from "./http";

// The Tennis Plan shop (VITE_SHOP_V1): public reads, no sign-in. Phase 1 sells from one shop
// (The Tennis Garage), named as the seller everywhere. Shapes follow ttp-api
// src/services/playerShop.js; nothing private (cost, stock counts, staff contacts) is sent.

export interface ShopReadyEstimate {
  days: number;
  /** "ready tomorrow" / "ready in about 3 days" — the same words the confirmation text uses. */
  label: string;
}

export interface ShopPoints {
  points_per_dollar: number;
  point_value_cents: number;
  redeem_block_points: number;
  redeem_block_cents: number;
  points_expiry_months: number;
}

export interface ShopSeller {
  id: number;
  name: string;
  slug: string;
  /** The shop's own page in this app, e.g. "/thetennisgarage". */
  profile_path: string;
  address: string | null;
  neighborhood: string | null;
  public_phone: string | null;
  phone_href: string | null;
  /** Null when the shop's number can't take texts. */
  sms_href: string | null;
  hours: Record<string, string> | string | null;
  timezone: string | null;
  /** Where the shop is (ttp-api #536), for distance and directions; null when not set. */
  lat?: number | null;
  lng?: number | null;
  collection_details: string | null;
  turnaround_days: number | null;
  tax_rate: number | null;
  exchange_policy: string | null;
  ready_estimate: ShopReadyEstimate | null;
  points: ShopPoints | null;
}

/**
 * A product photo (ttp-api #536): sized versions once processed (null until then), and the
 * original upload. With no gallery photos, one entry for image_url with null versions.
 */
export interface ShopImage {
  url_400: string | null;
  url_800: string | null;
  url_1600?: string | null;
  original_url: string | null;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
}

/** One catalogue racket on the shop home (all its weights). */
export interface ShopRacketCard {
  slug: string;
  brand: string;
  name: string;
  image_url: string | null;
  /** The first gallery photo (ttp-api #536); absent on older APIs. */
  image?: ShopImage | null;
  from_price_cents: number;
  weights_count: number;
  in_stock: boolean;
  is_stringers_pick: boolean;
  picked_by: string | null;
}

export interface ShopService {
  kind: "restring" | (string & {});
  name: string;
  from_price_cents: number | null;
  turnaround_days: number | null;
  /** Where booking it starts in this app, e.g. "/thetennisgarage/restring". */
  path: string;
}

export interface ShopHome {
  seller: ShopSeller;
  rackets: ShopRacketCard[];
  services: ShopService[];
}

export interface ShopGrip {
  grip_size: string;
  in_stock: boolean;
  /** One or two left. Exact counts are never sent. */
  low_stock: boolean;
  /** When this grip, bought unstrung, is ready ("Ready to collect now"); null when it's out (ttp-api #536). */
  ready?: string | null;
}

export interface ShopWeight {
  racket_product_id: number;
  weight_g: number | null;
  price_cents: number;
  image_url: string | null;
  specs: Record<string, string | number>;
  stringer_note: string | null;
  picked_by: string | null;
  in_stock: boolean;
  grips: ShopGrip[];
  points_to_earn: number | null;
  /** The string the drawer starts on for this weight; null → Unstrung (ttp-api #536). */
  preselect_string_id?: number | null;
}

/** One of the shop's strings for a new racket: labor is free, price_cents is the string only (before tax). */
export interface ShopStringOption {
  id: number;
  brand: string;
  name: string;
  category: string | null;
  category_label: string | null;
  material: string | null;
  feel_group: string | null;
  short_description: string | null;
  gauges: string[];
  price_cents: number;
  /** The stringer's recommendation for this kind of string; the API accepts any 40–70 lbs. */
  tension_default_lbs: number | null;
  tension_min_lbs: number | null;
  tension_max_lbs: number | null;
}

export interface ShopStringing {
  labor_free: boolean;
  strings: ShopStringOption[];
  /** The racket can be bought unstrung: no string, no stringing (ttp-api #532). Absent on older APIs. */
  unstrung_available?: boolean;
}

export interface ShopProduct {
  product: {
    slug: string;
    brand: string;
    name: string;
    description: string | null;
    image_url: string | null;
    /** The gallery (ttp-api #536); this PR shows the first only. */
    images?: ShopImage[] | null;
    specs: Record<string, string | number>;
    from_price_cents: number;
    in_stock: boolean;
    is_stringers_pick: boolean;
    picked_by: string | null;
    /**
     * When it's ready, worked out by the API at the time of asking (ttp-api #536): strung from the
     * restringing turnaround ("Ready tomorrow"), unstrung from the shop's hours ("Ready to collect
     * now"; null when the shop has no hours). Labels, capitalised, shown as they are.
     */
    ready?: { strung: string | null; unstrung: string | null } | null;
  };
  seller: ShopSeller;
  weights: ShopWeight[];
  /** Every racket is strung: labor free, the player picks one of these strings (ttp-api #529). */
  stringing?: ShopStringing | null;
}

export const getShopHome = (signal?: AbortSignal) => request<ShopHome>("/shop/home", { signal });

/** 404 (product_not_found) for an unknown racket or one nobody can buy right now. */
export const getShopProduct = (slug: string, signal?: AbortSignal) =>
  request<ShopProduct>(`/shop/products/${encodeURIComponent(slug)}`, { signal });
