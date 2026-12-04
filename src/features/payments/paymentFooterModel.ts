// The payment footer: Apple Pay / Google Pay, a saved card, or a new card, and which to show.
// Shared by the shop's checkout drawer and the lessons booking sheet (PaymentFooter.tsx).
// Moved from src/features/shop/shopCheckoutModel.ts, which re-exports it.
const clean = (value: unknown) => String(value ?? "").trim();
const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** How long the footer holds a skeleton while Stripe works out whether there's a wallet. */
export const WALLET_WAIT_MS = 1500;

/**
 * Whether Apple Pay / Google Pay can be shown: null while Stripe hasn't answered. The first
 * answer sticks, and so does giving up after WALLET_WAIT_MS ("timeout" → no wallet), so the
 * buttons never move under the player's thumb once shown.
 */
export function settleWallet(current: boolean | null, event: "available" | "unavailable" | "timeout"): boolean | null {
  if (current !== null) return current;
  return event === "available";
}

/**
 * What the footer shows (signed in, priced, the card step not open):
 * - "points": points cover it all → "Place order · paid with points", no card (today's path);
 * - "skeleton": Stripe hasn't said whether there's a wallet yet → a neutral block the button's height;
 * - "wallet-saved": the wallet button, then "Pay with Visa •••• 4242 · Change";
 * - "wallet-new": the wallet button, then "Pay with a card ›" (to the card step);
 * - "saved": "Pay $X" with the default saved card, then "Visa •••• 4242 · Change";
 * - "new": "Add card and pay $X" (to the card step).
 * wallet: true / false, or null while unknown; walletOffered: the quote can take a wallet at all
 * (expressElementsOptions); with it off, there's nothing to wait for.
 */
export type FooterState = "points" | "skeleton" | "wallet-saved" | "wallet-new" | "saved" | "new";

export function footerState({
  dueCents,
  walletOffered,
  wallet,
  hasSavedCard,
}: {
  dueCents: number;
  walletOffered: boolean;
  wallet: boolean | null;
  hasSavedCard: boolean;
}): FooterState {
  if (!(num(dueCents) > 0)) return "points";
  if (walletOffered && wallet === null) return "skeleton";
  if (walletOffered && wallet) return hasSavedCard ? "wallet-saved" : "wallet-new";
  return hasSavedCard ? "saved" : "new";
}

const BRANDS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "Amex",
  american_express: "Amex",
  discover: "Discover",
  diners: "Diners",
  jcb: "JCB",
  unionpay: "UnionPay",
};

/** "Visa •••• 4242"; an unknown brand is capitalised; no last4 → just the brand. */
export function cardLabel(card: { brand?: string | null; last4?: string | null }): string {
  const raw = clean(card.brand).toLowerCase();
  const brand = BRANDS[raw] || (raw ? `${raw.charAt(0).toUpperCase()}${raw.slice(1)}` : "Card");
  const last4 = clean(card.last4);
  return last4 ? `${brand} •••• ${last4}` : brand;
}


/**
 * Where a bank redirect comes back to after a wallet payment: the same URL the card step builds
 * for the shop (this page, with the order's hash route).
 */
export function walletReturnUrl(location: Pick<Location, "origin" | "pathname" | "search">, returnHash: string): string {
  return `${location.origin}${location.pathname}${location.search}${returnHash}`;
}
