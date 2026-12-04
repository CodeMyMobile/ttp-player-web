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
  assert.equal(rewardLabel(choices[1].reward), "$10 Tennis Garage credit (200 points)");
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
