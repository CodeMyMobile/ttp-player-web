/**
 * The booking sheet (VITE_LESSONS_V2, docs/LessonSheet.dc.html): its choices, summary and terms.
 * Every amount is the API's (checkout options), so the total is what the card is charged.
 */
import type { CheckoutOptions, ClassPack } from "../../api/lessonClasses";
import { dollars, pointsWorth } from "./lessonsListModel";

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
    // The Garage's "Single" points for a class paid on its own (ttp-api #559).
    reward: options.class.garage_reward ?? null,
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

/** "You'll earn 200 points at The Tennis Garage (worth $10)". */
export const rewardLabel = (reward: ClassPack["garage_reward"]): string | null =>
  reward && reward.points > 0 ? `You'll earn ${pointsWorth(reward.points, reward.credit_cents, reward.shop_name)}` : null;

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

// ─── Already has a pack (docs/LessonSheetPack.dc.html) ───

export interface PackToUse {
  purchaseId: number;
  name: string;
  total: number;
  left: number;
  used: number;
  expiresAt: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface CreditPurchase {
  id?: number | string;
  credits_total?: number;
  credits_remaining?: number;
  expires_at?: string | null;
  status?: string;
  lesson_types_allowed?: string[];
  metadata?: { package_snapshot?: { name?: string } };
}

/**
 * The pack to book this class with: one of this coach's paid packs with a class left that covers
 * group classes, the one that expires first (no expiry last). Null without one.
 */
export const packToUse = (
  purchases: CreditPurchase[],
  allowsGroup: (types: string[] | undefined) => boolean,
  now = new Date(),
): PackToUse | null => {
  const usable = purchases
    .filter((purchase) => ["succeeded", "partially_used"].includes(String(purchase.status)))
    .filter((purchase) => Number(purchase.credits_remaining) > 0 && allowsGroup(purchase.lesson_types_allowed))
    .filter((purchase) => !purchase.expires_at || new Date(purchase.expires_at) > now)
    .filter((purchase) => Number.isFinite(Number(purchase.id)));
  if (!usable.length) return null;
  const expiry = (purchase: CreditPurchase) => (purchase.expires_at ? new Date(purchase.expires_at).getTime() : Infinity);
  const pick = [...usable].sort((a, b) => expiry(a) - expiry(b))[0];
  const total = Math.max(Number(pick.credits_total) || 0, Number(pick.credits_remaining));
  const left = Number(pick.credits_remaining);
  return {
    purchaseId: Number(pick.id),
    name: pick.metadata?.package_snapshot?.name?.trim() || `${total}-class pack`,
    total,
    left,
    used: total - left,
    expiresAt: pick.expires_at ?? null,
  };
};

/** "Stan's 5-class pack · 3 of 5 left · expires Mar 30". */
export const packLine = (pack: PackToUse, coachFirstName: string | null): string => {
  const name = coachFirstName && !pack.name.toLowerCase().includes(coachFirstName.toLowerCase()) ? `${coachFirstName}'s ${pack.name}` : pack.name;
  const expires = pack.expiresAt ? new Date(pack.expiresAt) : null;
  const expiry = expires && !Number.isNaN(expires.getTime()) ? `expires ${MONTHS[expires.getMonth()]} ${expires.getDate()}` : null;
  return [name, `${pack.left} of ${pack.total} left`, expiry].filter(Boolean).join(" · ");
};

/** The progress bar: used, the one this booking uses, and the rest. */
export const packSegments = (pack: PackToUse): ("used" | "this" | "left")[] =>
  Array.from({ length: Math.min(pack.total, 20) }, (_, index) => (index < pack.used ? "used" : index === pack.used ? "this" : "left"));

export const afterBookingLine = (pack: PackToUse): string => {
  const after = pack.left - 1;
  return after === 0 ? "This is the last class in the pack" : `After this booking: ${after} left`;
};

const CHECKOUT_ERRORS: Record<string, string> = {
  class_full: "Sorry, the last spot just went. Join the waitlist from the class page.",
  already_booked: "You're already booked into this class.",
  payment_in_progress: "A payment for this class is already going through. Give it a moment.",
  class_started: "This class has already started.",
  class_cancelled: "This class has been cancelled.",
};

/**
 * What to tell the player when a checkout call fails. request() puts the API's JSON on
 * error.data ({ error: "class_full" }) and the same code or text on error.message; a bare code
 * we don't have words for gets the fallback, a sentence (Stripe's, say) is shown as it is.
 */
export const checkoutErrorText = (error: unknown, fallback: string): string => {
  const data = (error as { data?: { error?: string; detail?: string } } | null)?.data;
  const message = (error as Error | null)?.message || "";
  const code = data?.error || data?.detail || message;
  if (CHECKOUT_ERRORS[code]) return CHECKOUT_ERRORS[code];
  return message && !/^[a-z_]+$/.test(message) ? message : fallback;
};
