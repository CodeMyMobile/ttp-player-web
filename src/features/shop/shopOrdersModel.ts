// The player's shop orders (/shop/orders, VITE_SHOP_V1), kept out of the component so it can be
// tested: which orders are shop orders (they carry a racket), Current vs Past, and each row's
// text. The status reuses the confirmation's states (shopOrderModel), shortened for a list.
// Every amount and date is the order's own; nothing here prices anything.
import { money } from "./shopCheckoutModel";
import { orderEstimate, orderView, type ShopOrder, type ShopOrderItem } from "./shopOrderModel";

const clean = (value: unknown) => String(value ?? "").trim();
const lower = (value: unknown) => clean(value).toLowerCase();

/** A shop order has a racket on it. Restring-only orders have their own screens. */
export const isShopOrder = (order: ShopOrder | null | undefined): boolean =>
  Boolean(order) && Array.isArray(order!.items) && order!.items.some((item) => clean(item?.item_type) === "racket");

const DONE_FULFILLMENT = ["picked_up", "fulfilled", "cancelled"];
const DONE_PAYMENT = ["refunded", "partially_refunded", "cancelled"];

/** Current: not picked up, fulfilled or cancelled, and not refunded. */
export function isCurrentOrder(order: ShopOrder): boolean {
  return !DONE_FULFILLMENT.includes(lower(order.fulfillment_status)) && !DONE_PAYMENT.includes(lower(order.payment_status));
}

const timeOf = (order: ShopOrder): number => {
  const time = Date.parse(clean(order.created_at));
  return Number.isFinite(time) ? time : 0;
};

/** Newest first: by when it was placed, then by id. */
export function newestFirst(a: ShopOrder, b: ShopOrder): number {
  const byTime = timeOf(b) - timeOf(a);
  if (byTime) return byTime;
  return Number(b.id) - Number(a.id) || 0;
}

export interface OrderGroups {
  current: ShopOrder[];
  past: ShopOrder[];
}

/**
 * Never paid (an abandoned checkout, or one cancelled before paying): left off the list. The
 * API checks a card payment with Stripe before it answers, so a payment that went through is
 * already "paid" here. The order's own page still opens from its link.
 */
export const wasPaid = (order: ShopOrder): boolean => {
  const payment = lower(order.payment_status);
  return payment !== "" && payment !== "unpaid";
};

/** The paid shop orders among the player's orders, split into Current and Past, each newest first. */
export function groupShopOrders(orders: ShopOrder[] | null | undefined): OrderGroups {
  const shop = (Array.isArray(orders) ? orders : []).filter(isShopOrder).filter(wasPaid).sort(newestFirst);
  return { current: shop.filter(isCurrentOrder), past: shop.filter((order) => !isCurrentOrder(order)) };
}

/** "Solinco Blackout V2 300 (grip 4 3/8)" → "Solinco Blackout V2 300". */
export function racketName(item: ShopOrderItem | null | undefined): string {
  const label = clean(item?.label).replace(/\s*\(grip\b[^)]*\)\s*$/i, "").trim();
  return label || clean(item?.racket_make_model) || "Racket";
}

/** The list's short status, from the confirmation's states. */
export function shortStatus(order: ShopOrder): string {
  const view = orderView(order, { checksLeft: 0 });
  const fulfillment = lower(order.fulfillment_status);
  // Collected but not marked paid here (say, paid at the counter): it's still collected.
  if (view === "slow" && (fulfillment === "picked_up" || fulfillment === "fulfilled")) return "Collected";
  switch (view) {
    case "paid": {
      const estimate = orderEstimate(order, null);
      return estimate ? `Paid · ${estimate.label}` : "Paid";
    }
    case "ready":
      return "Ready to collect";
    case "collected":
      return "Collected";
    case "refunded":
      return "Refunded";
    case "cancelled":
      return "Cancelled";
    default:
      // Not paid (yet): the list doesn't know whether a payment is on its way.
      return "Not paid";
  }
}

export type RowTone = "good" | "wait" | "muted";

export interface OrderRow {
  id: string;
  title: string;
  imageUrl: string | null;
  /** "Order #42 · Dec 3, 2026 · $257.99" */
  meta: string;
  status: string;
  tone: RowTone;
}

/** "Dec 3, 2026", in the player's time zone (created_at is a real instant). */
export function orderDate(value: unknown, timeZone?: string): string | null {
  const time = Date.parse(clean(value));
  if (!Number.isFinite(time)) return null;
  return new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
}

export function orderRow(order: ShopOrder, timeZone?: string): OrderRow {
  const rackets = (order.items || []).filter((item) => clean(item?.item_type) === "racket");
  const first = rackets[0] || null;
  const qty = Math.max(1, Number(first?.item_qty) || 1);
  const name = racketName(first);
  const more = rackets.length - 1;
  const title = `${qty > 1 ? `${qty} × ` : ""}${name}${more > 0 ? ` + ${more} more` : ""}`;
  const date = orderDate(order.created_at, timeZone);
  const hasTotal = order.total_cents !== null && order.total_cents !== undefined && order.total_cents !== "";
  const meta = [`Order #${order.id}`, date, hasTotal ? money(Number(order.total_cents)) : null].filter(Boolean).join(" · ");
  const status = shortStatus(order);
  const tone: RowTone = status === "Ready to collect" || status.startsWith("Paid")
    ? "good"
    : status === "Not paid" ? "wait" : "muted";
  return { id: String(order.id), title, imageUrl: clean(first?.image_url) || null, meta, status, tone };
}
