/**
 * The booking sheet (VITE_LESSONS_V2, docs/LessonSheet.dc.html): its choices, summary and terms.
 * Every amount is the API's (checkout options), so the total is what the card is charged.
 */
import type { CheckoutOptions, ClassPack } from "../../api/lessonClasses";
import { dollars } from "./lessonsListModel";

export type ChoiceKey = "class" | `pack:${number}`;

export interface BookingChoice {
  key: ChoiceKey;
  title: string;
  detail: string;
  /** Before the card fee, as shown on the choice. */
  priceCents: number;
  /** Price + card fee: what the card is charged. */
  amountCents: number;
  cardFeeCents: number;
  perClassCents: number | null;
  savesCents: number | null;
  reward: ClassPack["garage_reward"];
  packId: number | null;
  validityMonths: number | null;
}

/** This class only, then each of the coach's packs the API priced. */
export const bookingChoices = (options: CheckoutOptions, packs: ClassPack[], coachFirstName: string | null): BookingChoice[] => {
  const withCoach = coachFirstName ? ` with ${coachFirstName}` : "";
  const single: BookingChoice = {
    key: "class",
    title: "This class only",
    detail: "Pay as you go",
    priceCents: options.class.price_cents,
    amountCents: options.class.amount_cents,
    cardFeeCents: options.class.card_fee_cents,
    perClassCents: null,
    savesCents: null,
    reward: null,
    packId: null,
    validityMonths: null,
  };
  const priced = new Map(options.packs.map((pack) => [pack.id, pack]));
  const packChoices = packs
    .filter((pack) => priced.has(pack.id))
    .map((pack): BookingChoice => {
      const cost = priced.get(pack.id)!;
      const more = pack.lesson_count - 1;
      const parts = [`This class + ${more} more${withCoach}`, pack.validity_months ? `use within ${pack.validity_months} months` : null];
      return {
        key: `pack:${pack.id}`,
        title: `${pack.lesson_count}-class pack`,
        detail: parts.filter(Boolean).join(" · "),
        priceCents: cost.price_cents,
        amountCents: cost.amount_cents,
        cardFeeCents: cost.card_fee_cents,
        perClassCents: pack.per_class_cents,
        savesCents: pack.saves_cents,
        reward: pack.garage_reward,
        packId: pack.id,
        validityMonths: pack.validity_months,
      };
    });
  return [single, ...packChoices];
};

/** "$10 Tennis Garage credit (200 points)". */
export const rewardLabel = (reward: ClassPack["garage_reward"]): string | null =>
  reward ? `${dollars(reward.credit_cents)} ${reward.shop_name.replace(/^The /, "")} credit (${reward.points} points)` : null;

export interface SummaryRow {
  label: string;
  value: string;
  tone?: "save" | "total";
}

/** "$200.00": the summary shows cents, as a receipt does. */
const exact = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The item, what a pack saves, the card fee, and the total charged. */
export const summaryRows = (choice: BookingChoice): SummaryRow[] => {
  const rows: SummaryRow[] = [{ label: choice.title, value: exact(choice.priceCents) }];
  if (choice.savesCents) rows.push({ label: "You save vs single classes", value: exact(choice.savesCents), tone: "save" });
  if (choice.cardFeeCents > 0) rows.push({ label: "Card fee", value: exact(choice.cardFeeCents) });
  rows.push({ label: "Total", value: exact(choice.amountCents), tone: "total" });
  return rows;
};

/** The small print under the summary. */
export const termsLine = (choice: BookingChoice, cancellation: string): string => {
  if (!choice.packId) return cancellation;
  const parts = [
    choice.validityMonths ? `Use your classes within ${choice.validityMonths} months.` : null,
    "You can ask for a refund on classes you haven't used.",
    cancellation,
    choice.reward ? "Garage credit lands in your wallet once payment clears." : null,
  ];
  return parts.filter(Boolean).join(" ");
};

/** "Pay $47.35", "Add card and pay $47.35". */
export const payWords = (choice: BookingChoice, newCard: boolean): string => {
  const amount = exact(choice.amountCents);
  return newCard ? `Add card and pay ${amount}` : `Pay ${amount}`;
};

/** A key for buying a pack: the same while the sheet is open, so a retry can't buy twice. */
export const newIdempotencyKey = (): string => {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
};
