// The shop's order confirmation (/shop/orders/:id, VITE_SHOP_V1), kept out of the component so
// it can be tested: which state the order is in, the status line, what was bought and the
// receipt. Every amount comes from the API's order (ttp-api playerOrderFields); nothing here
// prices anything. The ready estimate follows ttp-api src/lib/readyEstimate.js exactly, so the
// page says what the confirmation text says.
import { money } from "./shopCheckoutModel";

const clean = (value: unknown) => String(value ?? "").trim();
const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const present = (value: unknown) => value !== null && value !== undefined && value !== "";

export interface ShopOrderItem {
  id?: number | string;
  item_type?: string | null;
  item_qty?: number | string | null;
  label?: string | null;
  racket_make_model?: string | null;
  grip_size?: string | null;
  image_url?: string | null;
  string_brand?: string | null;
  string_name?: string | null;
  gauge?: string | null;
  tension_lbs_mains?: number | string | null;
  labor_waived?: boolean | null;
  unit_price_cents?: number | string | null;
  taxable_unit_cents?: number | string | null;
}

export interface ShopOrder {
  id: number | string;
  vendor_id?: number | string | null;
  fulfillment_status?: string | null;
  payment_status?: string | null;
  subtotal_cents?: number | string | null;
  discount_label?: string | null;
  discount_amount_cents?: number | string | null;
  tax_cents?: number | string | null;
  wallet_points_used?: number | string | null;
  wallet_points_cents?: number | string | null;
  wallet_credit_cents?: number | string | null;
  total_cents?: number | string | null;
  vendor_name?: string | null;
  vendor_address?: string | null;
  vendor_turnaround_days?: number | string | null;
  created_at?: string | null;
  items?: ShopOrderItem[] | null;
}

/** The shop as the order carries it (GET /player/restringing/orders/:id, ttp-api #530). */
export interface ShopOrderVendor {
  id?: number | string | null;
  name?: string | null;
  address?: string | null;
  public_phone?: string | null;
  hours?: unknown;
  neighborhood?: string | null;
  timezone?: string | null;
}

/** GET /player/restringing/orders/:id. points_to_earn is null once collected, cancelled or refunded, or unknown. */
export interface ShopOrderDetail {
  order: ShopOrder;
  items?: ShopOrderItem[] | null;
  vendor?: ShopOrderVendor | null;
  points_to_earn?: number | null;
  /** When it's ready (ttp-api #536): the API's label ("Ready tomorrow"), null once ready or done. */
  ready_estimate?: { label: string; kind?: string } | null;
}

export interface ReadyEstimate {
  days?: number;
  label: string;
}

/** ttp-api readyEstimate: 1 day or less → "ready tomorrow", else "ready in about N days"; null when unknown. */
export function readyEstimate(turnaroundDays: unknown): ReadyEstimate | null {
  if (turnaroundDays === null || turnaroundDays === undefined || turnaroundDays === "") return null;
  const days = Math.ceil(Number(turnaroundDays));
  if (!Number.isFinite(days) || days < 0) return null;
  return { days, label: days <= 1 ? "ready tomorrow" : `ready in about ${days} days` };
}

/**
 * The estimate for this order: the shop's turnaround as the order carries it; only when the
 * order has no such field at all, the shop home's seller estimate (same rule on the server).
 */
export function orderEstimate(order: ShopOrder, sellerEstimate: ReadyEstimate | null | undefined): ReadyEstimate | null {
  if (order && Object.prototype.hasOwnProperty.call(order, "vendor_turnaround_days")) {
    return readyEstimate(order.vendor_turnaround_days);
  }
  return sellerEstimate && present(sellerEstimate.days) ? readyEstimate(sellerEstimate.days) : null;
}

/**
 * The status line's estimate: the order's own ready_estimate from the API (ttp-api #536), in
 * running text ("ready to collect now"); null when the API says there's none. Only an older API
 * that doesn't send the field falls back to the turnaround (orderEstimate).
 * apiEstimate: the detail's ready_estimate, undefined when the field wasn't sent at all.
 */
export function statusEstimate(
  apiEstimate: { label?: string | null; kind?: string } | null | undefined,
  order: ShopOrder,
  sellerEstimate: ReadyEstimate | null | undefined,
): ReadyEstimate | null {
  if (apiEstimate === undefined) return orderEstimate(order, sellerEstimate);
  const label = clean(apiEstimate?.label);
  return label ? { label: `${label.charAt(0).toLowerCase()}${label.slice(1)}` } : null;
}

/** Paul's copy: "Paid · ready in about 3 days · we'll text you when it's ready". */
export function paidLine(estimate: ReadyEstimate | null): string {
  return estimate ? `Paid · ${estimate.label} · we'll text you when it's ready` : "Paid · we'll text you when it's ready";
}

/** The one order with its items attached, as the rest of this model reads it. */
export function orderFromDetail(detail: ShopOrderDetail | null | undefined): ShopOrder | null {
  if (!detail || !detail.order) return null;
  const items = Array.isArray(detail.items) ? detail.items : detail.order.items || [];
  return { ...detail.order, items };
}

export type OrderView = "paid" | "ready" | "collected" | "processing" | "slow" | "failed" | "refunded" | "cancelled";

/**
 * Which state to show. A card payment can land here before the shop's records say paid (the
 * bank's check, Stripe's webhook): that's "processing" while the page re-checks, then "slow".
 * redirectStatus is Stripe's redirect_status after a bank check ("failed" when it didn't go through).
 */
export function orderView(
  order: ShopOrder,
  { redirectStatus = null, checksLeft = 0 }: { redirectStatus?: string | null; checksLeft?: number } = {},
): OrderView {
  const payment = clean(order.payment_status).toLowerCase();
  const fulfillment = clean(order.fulfillment_status).toLowerCase();
  if (payment === "refunded" || payment === "partially_refunded") return "refunded";
  if (payment === "cancelled" || fulfillment === "cancelled") return "cancelled";
  if (payment === "paid") {
    if (fulfillment === "picked_up" || fulfillment === "fulfilled") return "collected";
    if (fulfillment === "ready_for_pickup") return "ready";
    return "paid";
  }
  if (clean(redirectStatus).toLowerCase() === "failed") return "failed";
  return checksLeft > 0 ? "processing" : "slow";
}

/** Whether the page should check again in a moment. */
export const keepChecking = (view: OrderView) => view === "processing";

export interface StatusText {
  title: string;
  detail: string | null;
}

export function statusText(view: OrderView, estimate: ReadyEstimate | null, sellerName: string): StatusText {
  const shop = clean(sellerName) || "the shop";
  switch (view) {
    case "paid":
      return { title: paidLine(estimate), detail: `Collect it at ${shop}.` };
    case "ready":
      return { title: `Ready to collect at ${shop}`, detail: null };
    case "collected":
      return { title: "Collected", detail: null };
    case "processing":
      return { title: "Payment processing…", detail: "This usually takes a few seconds." };
    case "slow":
      return {
        title: "Your payment is still processing",
        detail: "We'll text you when it's confirmed. You don't need to pay again.",
      };
    case "failed":
      return { title: "Your payment didn't go through", detail: "Try again from the shop, or text the shop if you need a hand." };
    case "refunded":
      return { title: "Refunded", detail: "This order was refunded." };
    case "cancelled":
    default:
      return { title: "Cancelled", detail: "This order was cancelled." };
  }
}

export interface BoughtLine {
  key: string;
  title: string;
  detail: string | null;
  /** The shop strung it with labor free (every shop racket, ttp-api #529). */
  laborFree: boolean;
  imageUrl: string | null;
}

/**
 * "Solinco Blackout V2 300 (grip 4 3/8)", then "Strung with Solinco Hyper-G 17 at 52 lbs". An
 * order with no restring item at all was bought unstrung (ttp-api #532): "Unstrung", no labor line.
 */
export function boughtLines(items: ShopOrderItem[] | null | undefined): BoughtLine[] {
  const list = Array.isArray(items) ? items : [];
  const strings = list.filter((item) => clean(item.item_type) === "restring");
  return list
    .filter((item) => clean(item.item_type) === "racket")
    .map((racket, index) => {
      const qty = Math.max(1, num(racket.item_qty));
      const name = clean(racket.label) || clean(racket.racket_make_model) || "Racket";
      const string = strings[index] || strings[0] || null;
      return {
        key: String(racket.id ?? `racket-${index}`),
        title: qty > 1 ? `${qty} × ${name}` : name,
        detail: string ? strungLine(string) : UNSTRUNG_LINE,
        laborFree: Boolean(string && string.labor_waived),
        imageUrl: clean(racket.image_url) || null,
      };
    });
}

export const UNSTRUNG_LINE = "Unstrung";

export function strungLine(item: ShopOrderItem): string {
  const name = [clean(item.string_brand), clean(item.string_name)].filter(Boolean).join(" ");
  const gauge = clean(item.gauge);
  const what = name ? `${name}${gauge ? ` ${gauge}` : ""}` : "your chosen string";
  const tension = present(item.tension_lbs_mains) ? ` at ${num(item.tension_lbs_mains)} lbs` : "";
  return `Strung with ${what}${tension}`;
}

export interface ReceiptRow {
  label: string;
  value: string;
  kind?: "free" | "discount" | "total" | "sub";
}

/** The receipt, from the order's own amounts (total_cents is what was charged, after points). */
export function receiptRows(order: ShopOrder, view: OrderView): ReceiptRow[] {
  const items = Array.isArray(order.items) ? order.items : [];
  const rows: ReceiptRow[] = [];
  items.filter((item) => clean(item.item_type) === "racket").forEach((item) => {
    const qty = Math.max(1, num(item.item_qty));
    rows.push({
      label: clean(item.label) || clean(item.racket_make_model) || "Racket",
      value: money(num(item.unit_price_cents) * qty),
    });
  });
  items.filter((item) => clean(item.item_type) === "restring").forEach((item) => {
    const qty = Math.max(1, num(item.item_qty));
    const name = [clean(item.string_brand), clean(item.string_name)].filter(Boolean).join(" ");
    const stringCents = item.labor_waived ? num(item.unit_price_cents) : num(item.taxable_unit_cents);
    rows.push({ label: name ? `String · ${name}` : "String", value: money(stringCents * qty) });
    if (item.labor_waived) rows.push({ label: "Stringing labor", value: "Free", kind: "free" });
  });
  if (present(order.subtotal_cents)) rows.push({ label: "Subtotal", value: money(num(order.subtotal_cents)), kind: "sub" });
  if (num(order.discount_amount_cents) > 0) {
    rows.push({ label: clean(order.discount_label) || "Discount", value: `−${money(num(order.discount_amount_cents))}`, kind: "discount" });
  }
  if (num(order.wallet_points_cents) > 0) {
    rows.push({
      label: `Points (${num(order.wallet_points_used)})`,
      value: `−${money(num(order.wallet_points_cents))}`,
      kind: "discount",
    });
  }
  if (num(order.wallet_credit_cents) > 0) {
    rows.push({ label: "Store credit", value: `−${money(num(order.wallet_credit_cents))}`, kind: "discount" });
  }
  rows.push({ label: "Tax", value: money(num(order.tax_cents)) });
  const paid = view === "paid" || view === "ready" || view === "collected";
  rows.push({ label: paid ? "Total paid" : "Total", value: money(num(order.total_cents)), kind: "total" });
  return rows;
}

/** "You'll earn 32 points at The Tennis Garage when you collect it." Only for a positive whole number from the API. */
export function pointsLine(points: unknown, shopName: string, view: OrderView): string | null {
  if (view !== "paid" && view !== "ready") return null;
  if (typeof points !== "number" || !Number.isInteger(points) || points <= 0) return null;
  return `You'll earn ${points} ${points === 1 ? "point" : "points"} at ${clean(shopName) || "the shop"} when you collect it.`;
}

/** On pickup the API saves the order's rackets to the player's rackets (ttp-api #530). */
export function racketsLine(order: ShopOrder, view: OrderView): string | null {
  if (view !== "paid" && view !== "ready") return null;
  const hasRacket = (order.items || []).some((item) => clean(item?.item_type) === "racket");
  return hasRacket ? "Your new racket is added to Your rackets when you collect it." : null;
}

export interface ShopContact {
  href: string;
  kind: "text" | "call";
}

const phoneHref = (prefix: string, phone: unknown) => {
  const normalized = clean(phone).replace(/\s+/g, "");
  return normalized ? `${prefix}:${normalized}` : null;
};

/**
 * "Questions? Text the shop": the order's shop phone when the API sent one. It's a call only
 * when the shop's public details (same shop) say the number can't take texts. Without the
 * order's phone, the public details' links.
 */
export function shopContact(
  vendorPhone: unknown,
  shop: { sms_href?: string | null; phone_href?: string | null } | null | undefined,
): ShopContact | null {
  const sms = phoneHref("sms", vendorPhone);
  if (sms) {
    const cannotText = Boolean(shop) && !shop!.sms_href && Boolean(shop!.phone_href);
    return cannotText ? { href: phoneHref("tel", vendorPhone)!, kind: "call" } : { href: sms, kind: "text" };
  }
  if (shop?.sms_href) return { href: shop.sms_href, kind: "text" };
  if (shop?.phone_href) return { href: shop.phone_href, kind: "call" };
  return null;
}

/** Stripe's redirect_status after a bank check. It's in the page's real query string (before the #). */
export function redirectStatusFrom(search: string | null | undefined): string | null {
  const params = new URLSearchParams(String(search || ""));
  return params.get("redirect_status");
}
