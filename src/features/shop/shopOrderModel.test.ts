import { test } from "node:test";
import assert from "node:assert/strict";

import {
  boughtLines,
  orderFromDetail,
  pointsLine,
  racketsLine,
  shopContact,
  keepChecking,
  orderEstimate,
  orderView,
  paidLine,
  readyEstimate,
  receiptRows,
  redirectStatusFrom,
  statusText,
  strungLine,
  type ShopOrder,
} from "./shopOrderModel";

test("ready estimate pins the same cases as the API (ttp-api src/lib/readyEstimate.js)", () => {
  assert.deepEqual(readyEstimate(0), { days: 0, label: "ready tomorrow" });
  assert.deepEqual(readyEstimate(1), { days: 1, label: "ready tomorrow" });
  assert.deepEqual(readyEstimate(3), { days: 3, label: "ready in about 3 days" });
  assert.deepEqual(readyEstimate("2.2"), { days: 3, label: "ready in about 3 days" });
  assert.equal(readyEstimate(null), null);
  assert.equal(readyEstimate(undefined), null);
  assert.equal(readyEstimate(""), null);
  assert.equal(readyEstimate(-1), null);
  assert.equal(readyEstimate("soon"), null);
});

test("Paul's copy, with and without an estimate", () => {
  assert.equal(paidLine(readyEstimate(1)), "Paid · ready tomorrow · we'll text you when it's ready");
  assert.equal(paidLine(readyEstimate(3)), "Paid · ready in about 3 days · we'll text you when it's ready");
  assert.equal(paidLine(null), "Paid · we'll text you when it's ready");
});

test("the estimate comes from the order's turnaround; the shop home only when the order has none", () => {
  const seller = { days: 1, label: "ready tomorrow" };
  assert.equal(orderEstimate({ id: 1, vendor_turnaround_days: 3 }, seller)!.label, "ready in about 3 days");
  // The order says the shop has no turnaround: no estimate, not the seller's.
  assert.equal(orderEstimate({ id: 1, vendor_turnaround_days: null }, seller), null);
  assert.equal(orderEstimate({ id: 1 }, seller)!.label, "ready tomorrow");
  assert.equal(orderEstimate({ id: 1 }, null), null);
});

test("order states", () => {
  const order = (payment: string, fulfillment = "pending"): ShopOrder => ({ id: 1, payment_status: payment, fulfillment_status: fulfillment });
  assert.equal(orderView(order("paid")), "paid");
  assert.equal(orderView(order("paid", "ready_for_pickup")), "ready");
  assert.equal(orderView(order("paid", "picked_up")), "collected");
  assert.equal(orderView(order("refunded")), "refunded");
  assert.equal(orderView(order("partially_refunded")), "refunded");
  assert.equal(orderView(order("unpaid", "cancelled")), "cancelled");
  assert.equal(orderView(order("cancelled")), "cancelled");
  // Unpaid right after paying: keep checking, then a calm message.
  assert.equal(orderView(order("unpaid"), { checksLeft: 3 }), "processing");
  assert.equal(orderView(order("unpaid"), { checksLeft: 0 }), "slow");
  assert.equal(orderView(order("unpaid"), { redirectStatus: "failed", checksLeft: 3 }), "failed");
  // Paid wins over a stale redirect status.
  assert.equal(orderView(order("paid"), { redirectStatus: "failed" }), "paid");
  assert.equal(keepChecking("processing"), true);
  assert.equal(keepChecking("slow"), false);
  assert.equal(keepChecking("paid"), false);
});

test("status text names the shop", () => {
  assert.deepEqual(statusText("paid", readyEstimate(1), "The Tennis Garage"), {
    title: "Paid · ready tomorrow · we'll text you when it's ready",
    detail: "Collect it at The Tennis Garage.",
  });
  assert.equal(statusText("ready", null, "The Tennis Garage").title, "Ready to collect at The Tennis Garage");
  assert.match(statusText("slow", null, "x").detail!, /don't need to pay again/);
});

const ORDER: ShopOrder = {
  id: 42,
  payment_status: "paid",
  fulfillment_status: "pending",
  subtotal_cents: 25799,
  tax_cents: 2451,
  wallet_points_used: 100,
  wallet_points_cents: 500,
  wallet_credit_cents: 0,
  total_cents: 27750,
  vendor_turnaround_days: 1,
  items: [
    { id: 1, item_type: "racket", item_qty: 1, label: "Solinco Blackout V2 300 (grip 4 3/8)", unit_price_cents: 23999 },
    {
      id: 2,
      item_type: "restring",
      item_qty: 1,
      string_brand: "Solinco",
      string_name: "Hyper-G",
      gauge: "17",
      tension_lbs_mains: 52,
      labor_waived: true,
      unit_price_cents: 1800,
      taxable_unit_cents: 1800,
    },
  ],
};

test("what was bought", () => {
  assert.deepEqual(boughtLines(ORDER.items), [
    { key: "1", title: "Solinco Blackout V2 300 (grip 4 3/8)", detail: "Strung with Solinco Hyper-G 17 at 52 lbs", laborFree: true, imageUrl: null },
  ]);
  assert.equal(strungLine({ item_type: "restring" }), "Strung with your chosen string");
});

test("the receipt uses the order's own amounts; total paid is total_cents", () => {
  assert.deepEqual(receiptRows(ORDER, "paid"), [
    { label: "Solinco Blackout V2 300 (grip 4 3/8)", value: "$239.99" },
    { label: "String · Solinco Hyper-G", value: "$18.00" },
    { label: "Stringing labor", value: "Free", kind: "free" },
    { label: "Subtotal", value: "$257.99", kind: "sub" },
    { label: "Points (100)", value: "−$5.00", kind: "discount" },
    { label: "Tax", value: "$24.51" },
    { label: "Total paid", value: "$277.50", kind: "total" },
  ]);
  assert.equal(receiptRows({ ...ORDER, payment_status: "refunded" }, "refunded").at(-1)!.label, "Total");
});

test("the one order with its items (GET /orders/:id)", () => {
  const order = orderFromDetail({ order: { id: 42 }, items: [{ id: 1, item_type: "racket" }], vendor: null, points_to_earn: 3 });
  assert.equal(order!.id, 42);
  assert.equal(order!.items!.length, 1);
  assert.deepEqual(orderFromDetail({ order: { id: 42 } })!.items, []);
  assert.equal(orderFromDetail(null), null);
  assert.equal(orderFromDetail({} as never), null);
});

test("points line only for a positive whole number from the API, before collection", () => {
  assert.equal(pointsLine(32, "The Tennis Garage", "paid"), "You'll earn 32 points at The Tennis Garage when you collect it.");
  assert.equal(pointsLine(1, "The Tennis Garage", "ready"), "You'll earn 1 point at The Tennis Garage when you collect it.");
  assert.equal(pointsLine(0, "x", "paid"), null);
  assert.equal(pointsLine(null, "x", "paid"), null);
  assert.equal(pointsLine(undefined, "x", "paid"), null);
  assert.equal(pointsLine(2.5, "x", "paid"), null);
  assert.equal(pointsLine("32", "x", "paid"), null);
  assert.equal(pointsLine(-4, "x", "paid"), null);
  assert.equal(pointsLine(32, "x", "collected"), null);
  assert.equal(pointsLine(32, "x", "processing"), null);
  assert.equal(pointsLine(32, "x", "refunded"), null);
  assert.equal(pointsLine(32, "", "paid"), "You'll earn 32 points at the shop when you collect it.");
});

test("Your rackets line for a racket order not yet collected", () => {
  const withRacket: ShopOrder = { id: 1, items: [{ item_type: "racket" }, { item_type: "restring" }] };
  assert.equal(racketsLine(withRacket, "paid"), "Your new racket is added to Your rackets when you collect it.");
  assert.equal(racketsLine(withRacket, "ready"), "Your new racket is added to Your rackets when you collect it.");
  assert.equal(racketsLine(withRacket, "collected"), null);
  assert.equal(racketsLine(withRacket, "cancelled"), null);
  assert.equal(racketsLine(withRacket, "slow"), null);
  assert.equal(racketsLine({ id: 1, items: [{ item_type: "restring" }] }, "paid"), null);
});

test("text the shop: the order's phone first", () => {
  assert.deepEqual(shopContact("+1 555 0100", null), { href: "sms:+15550100", kind: "text" });
  assert.deepEqual(shopContact("+15550100", { sms_href: "sms:+1999", phone_href: "tel:+1999" }), { href: "sms:+15550100", kind: "text" });
  // The shop's public details say the number can't take texts.
  assert.deepEqual(shopContact("+15550100", { sms_href: null, phone_href: "tel:+15550100" }), { href: "tel:+15550100", kind: "call" });
  // No phone on the order: the public details' links.
  assert.deepEqual(shopContact(null, { sms_href: "sms:+1999", phone_href: "tel:+1999" }), { href: "sms:+1999", kind: "text" });
  assert.deepEqual(shopContact("", { sms_href: null, phone_href: "tel:+1999" }), { href: "tel:+1999", kind: "call" });
  assert.equal(shopContact(null, null), null);
});

test("reading the bank-check redirect", () => {
  assert.equal(redirectStatusFrom("?payment_intent=pi_1&redirect_status=failed"), "failed");
  assert.equal(redirectStatusFrom(""), null);
});

// ttp-api #532: a racket bought unstrung has no restring item.
const UNSTRUNG_ORDER: ShopOrder = {
  ...ORDER,
  subtotal_cents: 23999,
  tax_cents: 2280,
  wallet_points_used: 0,
  wallet_points_cents: 0,
  total_cents: 26279,
  items: [{ id: 1, item_type: "racket", item_qty: 1, label: "Solinco Blackout V2 300 (grip 4 3/8)", unit_price_cents: 23999 }],
};

test("an unstrung racket says Unstrung, with no labor line", () => {
  assert.deepEqual(boughtLines(UNSTRUNG_ORDER.items), [
    { key: "1", title: "Solinco Blackout V2 300 (grip 4 3/8)", detail: "Unstrung", laborFree: false, imageUrl: null },
  ]);
  assert.deepEqual(receiptRows(UNSTRUNG_ORDER, "paid"), [
    { label: "Solinco Blackout V2 300 (grip 4 3/8)", value: "$239.99" },
    { label: "Subtotal", value: "$239.99", kind: "sub" },
    { label: "Tax", value: "$22.80" },
    { label: "Total paid", value: "$262.79", kind: "total" },
  ]);
});

test("the status line uses the order's own ready_estimate from the API", async () => {
  const { statusEstimate, paidLine } = await import("./shopOrderModel");
  const order = { id: 1, vendor_turnaround_days: 3 };
  assert.equal(paidLine(statusEstimate({ label: "Ready to collect now", kind: "now" }, order, null)), "Paid · ready to collect now · we'll text you when it's ready");
  assert.equal(paidLine(statusEstimate({ label: "Ready tomorrow", kind: "days" }, order, null)), "Paid · ready tomorrow · we'll text you when it's ready");
  assert.equal(paidLine(statusEstimate({ label: "Ready Monday", kind: "day" }, order, null)), "Paid · ready Monday · we'll text you when it's ready");
  // The API says none: no estimate, not the turnaround's.
  assert.equal(statusEstimate(null, order, null), null);
  // An older API without the field: the turnaround, as before.
  assert.equal(statusEstimate(undefined, order, null)!.label, "ready in about 3 days");
});
