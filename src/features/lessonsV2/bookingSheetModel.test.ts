import assert from "node:assert/strict";
import test from "node:test";

import type { CheckoutOptions, ClassPack } from "../../api/lessonClasses";
import { bookingChoices, payWords, rewardLabel, summaryRows, termsLine } from "./bookingSheetModel";

const options: CheckoutOptions = {
  class: { amount_cents: 4735, price_cents: 4500, card_fee_cents: 235 },
  packs: [{ id: 3, lesson_count: 5, amount_cents: 20700, price_cents: 20000, card_fee_cents: 700 }],
  payment: { payment_method_types: ["card", "link"], on_behalf_of: "acct_1" },
};
const pack = (extra: Partial<ClassPack> = {}): ClassPack => ({
  id: 3,
  name: "5-class pack",
  lesson_count: 5,
  price_cents: 20000,
  per_class_cents: 4000,
  saves_cents: 2500,
  validity_months: 4,
  garage_reward: { points: 200, credit_cents: 1000, shop_name: "The Tennis Garage", expires_in_days: 90 },
  ...extra,
});

test("choices: this class, then each pack the API priced", () => {
  const choices = bookingChoices(options, [pack(), pack({ id: 4, lesson_count: 10 })], "Stan");
  assert.equal(choices.length, 2);
  assert.deepEqual(choices.map((choice) => [choice.key, choice.title, choice.detail, choice.amountCents]), [
    ["class", "This class only", "Pay as you go", 4735],
    ["pack:3", "5-class pack", "This class + 4 more with Stan · use within 4 months", 20700],
  ]);
  assert.equal(rewardLabel(choices[1].reward), "You'll earn 200 points at The Tennis Garage (worth $10)");
  // The class on its own earns the Single points when the API sends them.
  const withSingle = bookingChoices(
    { ...options, class: { ...options.class, garage_reward: { points: 20, credit_cents: 100, shop_name: "The Tennis Garage", expires_in_days: 90 } } },
    [pack()],
    "Stan",
  );
  assert.equal(rewardLabel(withSingle[0].reward), "You'll earn 20 points at The Tennis Garage (worth $1)");
  assert.equal(rewardLabel(choices[0].reward), null);
  assert.equal(rewardLabel(null), null);
});

test("summary: the item, the saving, the card fee and the total charged", () => {
  const [single, five] = bookingChoices(options, [pack()], "Stan");
  assert.deepEqual(summaryRows(single), [
    { label: "This class only", value: "$45.00" },
    { label: "Card fee", value: "$2.35" },
    { label: "Total", value: "$47.35", tone: "total" },
  ]);
  assert.deepEqual(summaryRows(five), [
    { label: "5-class pack", value: "$200.00" },
    { label: "You save vs single classes", value: "$25.00", tone: "save" },
    { label: "Card fee", value: "$7.00" },
    { label: "Total", value: "$207.00", tone: "total" },
  ]);
  assert.equal(payWords(single, false), "Pay $47.35");
  assert.equal(payWords(five, true), "Add card and pay $207.00");
});

test("terms: the cancellation rule; for a pack, its expiry, refunds and when the credit lands", () => {
  const [single, five] = bookingChoices(options, [pack()], "Stan");
  const rule = "Free cancellation up to 24 hours before the class.";
  assert.equal(termsLine(single, rule), rule);
  assert.equal(
    termsLine(five, rule),
    "Use your classes within 4 months. You can ask for a refund on classes you haven't used. Free cancellation up to 24 hours before the class. Garage credit lands in your wallet once payment clears.",
  );
});

test("the pack to use: paid, a class left, covers group, not expired; soonest expiry first", async () => {
  const { packToUse, packLine, packSegments, afterBookingLine } = await import("./bookingSheetModel");
  const allowsGroup = (types: string[] | undefined) => !types?.length || types.includes("group");
  const now = new Date("2026-12-04T12:00:00Z");
  const purchases = [
    { id: 1, status: "succeeded", credits_total: 10, credits_remaining: 6, expires_at: "2027-06-01T00:00:00Z" },
    { id: 2, status: "partially_used", credits_total: 5, credits_remaining: 3, expires_at: "2027-03-30T12:00:00Z", metadata: { package_snapshot: { name: "5-class pack" } } },
    { id: 3, status: "succeeded", credits_total: 5, credits_remaining: 0, expires_at: "2027-01-01T00:00:00Z" },
    { id: 4, status: "succeeded", credits_total: 5, credits_remaining: 5, expires_at: "2026-12-01T00:00:00Z" },
    { id: 5, status: "succeeded", credits_total: 5, credits_remaining: 5, expires_at: null, lesson_types_allowed: ["private"] },
    { id: 6, status: "pending_payment", credits_total: 5, credits_remaining: 5, expires_at: null },
  ];
  const pack = packToUse(purchases, allowsGroup, now)!;
  assert.deepEqual(pack, { purchaseId: 2, name: "5-class pack", total: 5, left: 3, used: 2, expiresAt: "2027-03-30T12:00:00Z" });
  assert.equal(packLine(pack, "Stan"), "Stan's 5-class pack · 3 of 5 left · expires Mar 30");
  assert.deepEqual(packSegments(pack), ["used", "used", "this", "left", "left"]);
  assert.equal(afterBookingLine(pack), "After this booking: 2 left");
  assert.equal(afterBookingLine({ ...pack, left: 1 }), "This is the last class in the pack");
  assert.equal(packToUse(purchases.slice(2), allowsGroup, now), null);
});

test("checkout errors: the API's code from error.data, Stripe's sentence as is, else the fallback", async () => {
  const { checkoutErrorText } = await import("./bookingSheetModel");
  const apiError = (code: string) => Object.assign(new Error(code), { status: 409, data: { error: code } });
  assert.equal(checkoutErrorText(apiError("class_full"), "x"), "Sorry, the last spot just went. Join the waitlist from the class page.");
  assert.equal(checkoutErrorText(apiError("already_booked"), "x"), "You're already booked into this class.");
  assert.equal(checkoutErrorText(apiError("weird_code"), "Try again."), "Try again.");
  assert.equal(checkoutErrorText(new Error("Your card was declined."), "x"), "Your card was declined.");
  assert.equal(checkoutErrorText(null, "Try again."), "Try again.");
});
