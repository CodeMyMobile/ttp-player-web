import { test } from "node:test";
import assert from "node:assert/strict";

import {
  groupShopOrders,
  isCurrentOrder,
  isShopOrder,
  orderDate,
  orderRow,
  racketName,
  shortStatus,
  wasPaid,
} from "./shopOrdersModel";
import type { ShopOrder } from "./shopOrderModel";

const racket = { item_type: "racket", label: "Solinco Blackout V2 300 (grip 4 3/8)", image_url: "https://img/x.png" };
const restring = { item_type: "restring", string_brand: "Solinco", string_name: "Hyper-G" };

const order = (id: number, payment: string, fulfillment: string, extra: Partial<ShopOrder> = {}): ShopOrder => ({
  id,
  payment_status: payment,
  fulfillment_status: fulfillment,
  created_at: `2026-11-${String(id).padStart(2, "0")}T18:00:00.000Z`,
  total_cents: 27550,
  vendor_turnaround_days: 1,
  items: [racket, restring],
  ...extra,
});

test("shop orders are the ones with a racket on them", () => {
  assert.equal(isShopOrder(order(1, "paid", "pending")), true);
  assert.equal(isShopOrder(order(1, "paid", "pending", { items: [restring] })), false);
  assert.equal(isShopOrder(order(1, "paid", "pending", { items: [] })), false);
  assert.equal(isShopOrder({ id: 1 }), false);
  assert.equal(isShopOrder(null), false);
});

test("current: not picked up, fulfilled or cancelled, and not refunded", () => {
  assert.equal(isCurrentOrder(order(1, "paid", "pending")), true);
  assert.equal(isCurrentOrder(order(1, "paid", "in_progress")), true);
  assert.equal(isCurrentOrder(order(1, "paid", "ready_for_pickup")), true);
  assert.equal(isCurrentOrder(order(1, "unpaid", "pending")), true);
  assert.equal(isCurrentOrder(order(1, "paid", "picked_up")), false);
  assert.equal(isCurrentOrder(order(1, "paid", "fulfilled")), false);
  assert.equal(isCurrentOrder(order(1, "unpaid", "cancelled")), false);
  assert.equal(isCurrentOrder(order(1, "refunded", "pending")), false);
  assert.equal(isCurrentOrder(order(1, "partially_refunded", "ready_for_pickup")), false);
  assert.equal(isCurrentOrder(order(1, "cancelled", "pending")), false);
});

test("grouping drops restring-only orders and sorts each group newest first", () => {
  const groups = groupShopOrders([
    order(3, "paid", "picked_up"),
    order(9, "paid", "pending"),
    order(5, "paid", "pending", { items: [restring] }),
    order(12, "paid", "ready_for_pickup"),
    order(7, "refunded", "pending"),
    order(10, "paid", "fulfilled"),
  ]);
  assert.deepEqual(groups.current.map((o) => o.id), [12, 9]);
  assert.deepEqual(groups.past.map((o) => o.id), [10, 7, 3]);
  assert.deepEqual(groupShopOrders(null), { current: [], past: [] });
});

test("orders never paid are left off: abandoned checkouts, and ones cancelled before paying", () => {
  assert.equal(wasPaid(order(1, "unpaid", "pending")), false);
  assert.equal(wasPaid(order(1, "", "pending")), false);
  assert.equal(wasPaid(order(1, "paid", "pending")), true);
  assert.equal(wasPaid(order(1, "refunded", "cancelled")), true);
  const groups = groupShopOrders([
    order(2, "unpaid", "pending"),
    order(4, "unpaid", "cancelled"),
    order(6, "paid", "pending"),
    order(8, "refunded", "cancelled"),
  ]);
  assert.deepEqual(groups.current.map((o) => o.id), [6]);
  assert.deepEqual(groups.past.map((o) => o.id), [8]);
});

test("same time: the higher id first", () => {
  const at = "2026-11-20T18:00:00.000Z";
  const groups = groupShopOrders([order(4, "paid", "pending", { created_at: at }), order(6, "paid", "pending", { created_at: at })]);
  assert.deepEqual(groups.current.map((o) => o.id), [6, 4]);
});

test("the racket's name without the grip", () => {
  assert.equal(racketName(racket), "Solinco Blackout V2 300");
  assert.equal(racketName({ label: "Head Speed MP (Grip 2)" }), "Head Speed MP");
  assert.equal(racketName({ label: "Wilson Clash 100" }), "Wilson Clash 100");
  assert.equal(racketName({ label: "", racket_make_model: "Babolat Pure Aero" }), "Babolat Pure Aero");
  assert.equal(racketName(null), "Racket");
});

test("short status reuses the confirmation's states", () => {
  assert.equal(shortStatus(order(1, "paid", "pending")), "Paid · ready tomorrow");
  assert.equal(shortStatus(order(1, "paid", "in_progress", { vendor_turnaround_days: 3 })), "Paid · ready in about 3 days");
  assert.equal(shortStatus(order(1, "paid", "pending", { vendor_turnaround_days: null })), "Paid");
  assert.equal(shortStatus(order(1, "paid", "ready_for_pickup")), "Ready to collect");
  assert.equal(shortStatus(order(1, "paid", "picked_up")), "Collected");
  assert.equal(shortStatus(order(1, "paid", "fulfilled")), "Collected");
  assert.equal(shortStatus(order(1, "refunded", "picked_up")), "Refunded");
  assert.equal(shortStatus(order(1, "unpaid", "cancelled")), "Cancelled");
  assert.equal(shortStatus(order(1, "unpaid", "pending")), "Not paid");
  assert.equal(shortStatus(order(1, "unpaid", "picked_up")), "Collected");
});

test("a row: name, image, order number, date, total and status", () => {
  assert.deepEqual(orderRow(order(9, "paid", "pending"), "America/Los_Angeles"), {
    id: "9",
    title: "Solinco Blackout V2 300",
    imageUrl: "https://img/x.png",
    meta: "Order #9 · Nov 9, 2026 · $275.50",
    status: "Paid · ready tomorrow",
    tone: "good",
  });
  const two = orderRow(order(9, "paid", "picked_up", {
    items: [{ ...racket, item_qty: 2, image_url: null }, { item_type: "racket", label: "Head Speed MP (grip 2)" }],
    total_cents: null,
    created_at: null,
  }), "UTC");
  assert.equal(two.title, "2 × Solinco Blackout V2 300 + 1 more");
  assert.equal(two.imageUrl, null);
  assert.equal(two.meta, "Order #9");
  assert.equal(two.tone, "muted");
  assert.equal(orderRow(order(9, "unpaid", "pending"), "UTC").tone, "wait");
});

test("dates", () => {
  assert.equal(orderDate("2026-12-03T18:00:00.000Z", "America/New_York"), "Dec 3, 2026");
  assert.equal(orderDate("", "UTC"), null);
  assert.equal(orderDate("soon", "UTC"), null);
});

test("an unstrung order (no restring item) lists like any other", () => {
  const unstrung = order(4, "paid", "pending", { total_cents: 26279, items: [racket] });
  assert.equal(isShopOrder(unstrung), true);
  assert.deepEqual(groupShopOrders([unstrung]).current.map((row) => row.id), [4]);
  const row = orderRow(unstrung, "America/Los_Angeles");
  assert.equal(row.title, "Solinco Blackout V2 300");
  assert.equal(row.meta, "Order #4 · Nov 4, 2026 · $262.79");
  assert.equal(row.status, "Paid · ready tomorrow");
});
