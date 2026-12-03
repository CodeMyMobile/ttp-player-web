// The shop's checkout drawer (/shop/p/:slug → Buy), kept out of the component so it can be
// tested: the request it sends, the string and tension choice, the points switch, the summary
// rows, the seller line and the Pay button. Every amount shown comes from the API (the product's
// prices before sign-in, then POST /player/restringing/quote); nothing here prices the order, and
// the quote and the charge run the same pricing on the server (ttp-api pricePlayerCheckout).
import type { ShopSeller, ShopStringOption, ShopWeight } from "../../api/shop";

const clean = (value: unknown) => String(value ?? "").trim();
const num = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Money on a receipt: always cents ("$18.00", "$282.50"). */
export function money(cents: number): string {
  return `$${(num(cents) / 100).toFixed(2)}`;
}

/** What the API takes for tension on a new racket (ttp-api racketStringing). */
export const TENSION_LIMITS = { minLbs: 40, maxLbs: 70, fallbackLbs: 52 } as const;

export interface StringChoice {
  stringId: number | null;
  gauge: string | null;
  tensionLbs: number | null;
  /** Bought unstrung (ttp-api #532): no string, no gauge, no tension. */
  unstrung?: boolean;
}

export const NO_STRING: StringChoice = { stringId: null, gauge: null, tensionLbs: null };

/** The racket with no string and no stringing: the player pays the racket and its tax only. */
export const UNSTRUNG: StringChoice = { stringId: null, gauge: null, tensionLbs: null, unstrung: true };

/** The Unstrung choice as the picker shows it, first, ahead of the shop's strings. */
export const UNSTRUNG_OPTION = { label: "Unstrung", sublabel: "No string, no stringing — just the racket" } as const;

/**
 * Whether this racket can be bought unstrung: only when the API says so. An older API doesn't
 * send unstrung_available, and would refuse an unstrung line, so the choice isn't shown.
 */
export function unstrungAvailable(stringing: { unstrung_available?: boolean | null } | null | undefined): boolean {
  return stringing?.unstrung_available === true;
}

/** What the picker and the Pay button say before anything is chosen. */
export function choosePrompt(canBuyUnstrung: boolean): string {
  return canBuyUnstrung ? "Choose a string or Unstrung" : "Choose a string";
}

/** The strings a player can choose: the shop's in-stock list as the product sends it. */
export function stringOptions(stringing: { strings?: ShopStringOption[] | null } | null | undefined): ShopStringOption[] {
  return Array.isArray(stringing?.strings) ? stringing!.strings.filter((option) => option && option.id) : [];
}

export function findString(options: ShopStringOption[], id: number | null): ShopStringOption | null {
  if (!id) return null;
  return options.find((option) => Number(option.id) === Number(id)) || null;
}

/** The tension range offered for a string: its recommended range inside 40–70 lbs. */
export function tensionRange(option: ShopStringOption | null): { min: number; max: number; start: number } {
  const lo = num(option?.tension_min_lbs) || TENSION_LIMITS.minLbs;
  const hi = num(option?.tension_max_lbs) || TENSION_LIMITS.maxLbs;
  const min = Math.max(TENSION_LIMITS.minLbs, Math.min(lo, hi));
  const max = Math.min(TENSION_LIMITS.maxLbs, Math.max(lo, hi));
  const start = clampTension(num(option?.tension_default_lbs) || TENSION_LIMITS.fallbackLbs, { min, max });
  return { min, max, start };
}

export function clampTension(lbs: number, range: { min: number; max: number }): number {
  const value = Math.round(num(lbs));
  return Math.min(range.max, Math.max(range.min, value || range.min));
}

/** Picking a string: its only gauge (or the first), and its recommended tension. */
export function chooseString(option: ShopStringOption): StringChoice {
  const gauges = (option.gauges || []).map(String);
  return { stringId: Number(option.id), gauge: gauges[0] || null, tensionLbs: tensionRange(option).start };
}

/** The drawer's heading line for the choice: "strung Solinco Hyper-G 17 at 52 lbs", "Unstrung", or nothing. */
export function choiceHeadline(option: ShopStringOption | null, choice: StringChoice): string | null {
  if (choice.unstrung) return UNSTRUNG_OPTION.label;
  return option ? `strung ${stringLabel(option, choice)}` : null;
}

/**
 * "Ready tomorrow · we'll text you when it's ready". The label is the API's, never worked out here:
 * the quote's ready_estimate once there is one, before that the product page's label for the
 * choice (strung or unstrung). Null when the API has no estimate.
 */
export function readyLine(label: string | null | undefined): string | null {
  const ready = clean(label);
  if (!ready) return null;
  return `${ready.charAt(0).toUpperCase()}${ready.slice(1)} · we'll text you when it's ready`;
}

/** The label the drawer shows: the quote's ready_estimate once quoted, else the page's label. */
export function drawerReadyLabel(quote: Pick<ShopQuote, "ready_estimate"> | null | undefined, pageLabel: string | null): string | null {
  if (quote && Object.prototype.hasOwnProperty.call(quote, "ready_estimate")) {
    return clean(quote.ready_estimate?.label) || null;
  }
  return pageLabel;
}

// ---- Where you'll collect it ----

const COUNTRY = /^(usa|us|united states( of america)?)$/i;
const STATE_ZIP = /^[A-Z]{2}(\s+\d{5}(-\d{4})?)?$/;

/**
 * "12625 Westminster Ave, Mar Vista" from "12625 Westminster Ave, Los Angeles, CA 90066, USA" and
 * the neighbourhood: the country, the state and zip, and the city before them are dropped. An
 * address that doesn't end that way is kept as it is. Empty when there's no address.
 */
export function shortAddress(address: string | null | undefined, neighborhood?: string | null): string {
  const parts = clean(address).split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length && COUNTRY.test(parts[parts.length - 1])) parts.pop();
  if (parts.length > 1 && STATE_ZIP.test(parts[parts.length - 1])) {
    parts.pop();
    if (parts.length > 1) parts.pop();
  }
  const place = clean(neighborhood);
  if (place && !parts.some((part) => part.toLowerCase() === place.toLowerCase())) parts.push(place);
  return parts.join(", ");
}

/** iPhone, iPad (including iPadOS, which says it's a Mac with touch) or iPod. */
export function isAppleMobile(nav: { userAgent?: string; platform?: string; maxTouchPoints?: number } | null | undefined): boolean {
  if (!nav) return false;
  const ua = String(nav.userAgent || "");
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  return String(nav.platform || "") === "MacIntel" && Number(nav.maxTouchPoints) > 1;
}

/**
 * Directions to the shop: Apple Maps on iOS, Google Maps elsewhere; to its lat/lng when both are
 * known, else its address. Null with neither.
 */
export function directionsUrl(
  seller: { lat?: unknown; lng?: unknown; address?: string | null },
  appleMaps: boolean,
): string | null {
  const lat = Number(seller.lat);
  const lng = Number(seller.lng);
  const hasPoint = seller.lat !== null && seller.lat !== undefined && seller.lng !== null && seller.lng !== undefined
    && Number.isFinite(lat) && Number.isFinite(lng);
  const destination = hasPoint ? `${lat},${lng}` : clean(seller.address);
  if (!destination) return null;
  return appleMaps
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(destination)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

/** "Solinco Hyper-G 17 at 52 lbs". */
export function stringLabel(option: ShopStringOption | null, choice: StringChoice): string {
  if (!option) return "";
  const name = `${clean(option.brand)} ${clean(option.name)}`.trim();
  const gauge = clean(choice.gauge);
  const tension = choice.tensionLbs ? ` at ${choice.tensionLbs} lbs` : "";
  return `${name}${gauge ? ` ${gauge}` : ""}${tension}`;
}

/**
 * Ready to quote and pay: Unstrung (when this racket can be bought unstrung), or a string (and a
 * gauge when the string has several).
 */
export function choiceComplete(options: ShopStringOption[], choice: StringChoice, canBuyUnstrung = false): boolean {
  if (choice.unstrung) return canBuyUnstrung;
  const option = findString(options, choice.stringId);
  if (!option) return false;
  if ((option.gauges || []).length > 1 && !clean(choice.gauge)) return false;
  return true;
}

/**
 * The drawer's state in the link, next to W3's ?w=&g=: buy=1 (open), s (string id, or "unstrung"),
 * ga (gauge), t (tension). A reload or a sign-in that leaves the page comes back to the same choice.
 */
export interface DrawerState {
  open: boolean;
  choice: StringChoice;
}

/** The link's marker for Unstrung, in place of a string id: ?s=unstrung. */
export const UNSTRUNG_PARAM = "unstrung";

export function parseDrawerState(search: string | URLSearchParams | null | undefined): DrawerState {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search || "");
  const open = params.get("buy") === "1";
  if (params.get("s") === UNSTRUNG_PARAM) return { open, choice: { ...UNSTRUNG } };
  const s = Number(params.get("s"));
  const t = Number(params.get("t"));
  return {
    open,
    choice: {
      stringId: Number.isInteger(s) && s > 0 ? s : null,
      gauge: clean(params.get("ga")) || null,
      tensionLbs: Number.isFinite(t) && t >= TENSION_LIMITS.minLbs && t <= TENSION_LIMITS.maxLbs ? Math.round(t) : null,
    },
  };
}

/**
 * Writes the drawer's state into params (W3's w and g untouched). Closed keeps the string choice
 * (no buy=1), so reopening the drawer comes back to what the player chose rather than the preselect.
 */
export function writeDrawerState(params: URLSearchParams, state: DrawerState): URLSearchParams {
  const next = new URLSearchParams(params);
  ["buy", "s", "ga", "t"].forEach((key) => next.delete(key));
  if (state.open) next.set("buy", "1");
  if (state.choice.unstrung) {
    next.set("s", UNSTRUNG_PARAM);
    return next;
  }
  if (state.choice.stringId) next.set("s", String(state.choice.stringId));
  if (state.choice.stringId && clean(state.choice.gauge)) next.set("ga", clean(state.choice.gauge));
  if (state.choice.stringId && state.choice.tensionLbs) next.set("t", String(state.choice.tensionLbs));
  return next;
}

/**
 * A choice read from a link, checked against the strings on offer: unknown string → none;
 * Unstrung → none when this racket can't be bought unstrung (say, an older API).
 */
export function resolveChoice(options: ShopStringOption[], requested: StringChoice, canBuyUnstrung = false): StringChoice {
  if (requested.unstrung) return canBuyUnstrung ? { ...UNSTRUNG } : NO_STRING;
  const option = findString(options, requested.stringId);
  if (!option) return NO_STRING;
  const start = chooseString(option);
  const gauges = (option.gauges || []).map(String);
  const gauge = requested.gauge && gauges.includes(requested.gauge) ? requested.gauge : start.gauge;
  const tension = requested.tensionLbs ? clampTension(requested.tensionLbs, tensionRange(option)) : start.tensionLbs;
  return { stringId: start.stringId, gauge, tensionLbs: tension };
}

export interface CheckoutRacketLine {
  item_type: "racket";
  racket_product_id: number;
  grip_size: string;
  item_qty: number;
  /** The string to put on it; never sent with unstrung (the API refuses unstrung_with_string). */
  string?: { string_id: number; gauge?: string; tension_lbs?: number };
  unstrung?: true;
}

/**
 * The items for POST /player/restringing/quote and /checkout: one strung racket, or one racket
 * with `unstrung: true` and no string.
 */
export function checkoutItems(weight: Pick<ShopWeight, "racket_product_id">, grip: string, choice: StringChoice): CheckoutRacketLine[] {
  const racket = { item_type: "racket" as const, racket_product_id: Number(weight.racket_product_id), grip_size: grip, item_qty: 1 };
  if (choice.unstrung) return [{ ...racket, unstrung: true }];
  const string: CheckoutRacketLine["string"] = { string_id: Number(choice.stringId) };
  if (clean(choice.gauge)) string.gauge = clean(choice.gauge);
  if (choice.tensionLbs) string.tension_lbs = Number(choice.tensionLbs);
  return [{ ...racket, string }];
}

// ---- The quote (POST /player/restringing/quote) ----

export interface QuoteWallet {
  points?: number;
  redeemable_points?: number;
  redeem_block_points?: number;
  redeem_block_cents?: number;
  credit_cents?: number;
  loyalty_enabled?: boolean;
}

export interface QuoteItem {
  item_type: string;
  label?: string | null;
  labor_waived?: boolean;
  unit_price_cents?: number;
  taxable_unit_cents?: number;
  item_qty?: number;
  string?: { id: number; name: string; gauge: string | null; tension_lbs: number | null } | null;
}

/**
 * What Apple Pay / Google Pay need before the order exists (ttp-api #535, Stripe's deferred
 * intent): the shop's connected account the payment is on behalf of (null when the shop is the
 * platform) and the method types the checkout's payment intent takes. An older API doesn't send it.
 */
export interface QuotePayment {
  on_behalf_of?: string | null;
  payment_method_types?: string[] | null;
}

export interface ShopQuote {
  /** When this order would be ready (ttp-api #536): the API's label, shown as it is. */
  ready_estimate?: { label: string; kind?: string } | null;
  wallet?: QuoteWallet | null;
  payment?: QuotePayment | null;
  pricing: {
    subtotal_cents: number;
    tax_cents: number;
    total_cents: number;
    wallet_points_used?: number;
    wallet_points_cents?: number;
    wallet_credit_cents?: number;
    amount_due_cents?: number;
    points_to_earn?: number;
  };
  items?: QuoteItem[];
}

/**
 * The points switch: on, it uses every whole reward that fits the order (100 points = $5 at The
 * Tennis Garage, from the wallet the quote sends). Null when the player has no reward to use.
 */
export function pointsSwitch(wallet: QuoteWallet | null | undefined, totalCents: number): { points: number; cents: number } | null {
  if (!wallet || wallet.loyalty_enabled === false) return null;
  const blockPoints = Math.max(1, num(wallet.redeem_block_points) || 100);
  const blockCents = num(wallet.redeem_block_cents);
  if (blockCents <= 0) return null;
  const blocks = Math.min(Math.floor(num(wallet.redeemable_points) / blockPoints), Math.floor(num(totalCents) / blockCents));
  if (blocks <= 0) return null;
  return { points: blocks * blockPoints, cents: blocks * blockCents };
}

/** "Use 100 points · $5.00 off". */
export function pointsSwitchLabel(option: { points: number; cents: number }): string {
  return `Use ${option.points} points · ${money(option.cents)} off`;
}

export interface SummaryRow {
  label: string;
  value: string;
  kind?: "free" | "discount" | "total";
}

/**
 * Before sign-in (no quote yet): the racket at its listed price, then the string and free labor
 * when it's being strung; tax and total come after sign-in. Unstrung → the racket only.
 */
export function previewRows(
  racketLabel: string,
  racketPriceCents: number,
  option: ShopStringOption | null,
  choice: StringChoice,
): SummaryRow[] {
  const rows: SummaryRow[] = [{ label: racketLabel, value: money(racketPriceCents) }];
  if (!choice.unstrung) {
    if (option) rows.push({ label: `String · ${clean(option.brand)} ${clean(option.name)}`.trim(), value: money(option.price_cents) });
    rows.push({ label: "Stringing labor", value: "Free", kind: "free" });
  }
  return rows;
}

/**
 * The summary, all from the quote: the racket, the string, stringing labor (free), points used,
 * tax and the total to pay. Mirrors docs/Order.dc.html. An unstrung racket's quote has no
 * restring item, so it's just the racket, tax and total.
 */
export function summaryRows(quote: ShopQuote, racketName: string): SummaryRow[] {
  const items = quote.items || [];
  const rows: SummaryRow[] = [];
  items.filter((item) => item.item_type === "racket").forEach((item) => {
    rows.push({ label: clean(item.label) || racketName, value: money(num(item.unit_price_cents) * Math.max(1, num(item.item_qty))) });
  });
  items.filter((item) => item.item_type === "restring").forEach((item) => {
    const qty = Math.max(1, num(item.item_qty));
    const stringCents = item.labor_waived ? num(item.unit_price_cents) : num(item.taxable_unit_cents);
    const name = clean(item.string?.name);
    rows.push({ label: name ? `String · ${name}` : "String", value: money(stringCents * qty) });
    if (item.labor_waived) rows.push({ label: "Stringing labor", value: "Free", kind: "free" });
  });
  const pricing = quote.pricing;
  if (num(pricing.wallet_points_cents) > 0) {
    rows.push({ label: `Points (${num(pricing.wallet_points_used)})`, value: `−${money(num(pricing.wallet_points_cents))}`, kind: "discount" });
  }
  if (num(pricing.wallet_credit_cents) > 0) {
    rows.push({ label: "Store credit", value: `−${money(num(pricing.wallet_credit_cents))}`, kind: "discount" });
  }
  rows.push({ label: "Tax", value: money(num(pricing.tax_cents)) });
  rows.push({ label: "Total", value: money(amountDueCents(quote)), kind: "total" });
  return rows;
}

/** What's left to pay after points: the quote's amount_due_cents (its total when there's none). */
export function amountDueCents(quote: ShopQuote): number {
  const due = quote.pricing.amount_due_cents;
  return due === undefined || due === null ? num(quote.pricing.total_cents) : num(due);
}

/** The Pay button: "Pay $282.50", exactly the quote's amount due; points covering it all → no card. */
export function payLabel(quote: ShopQuote | null): string {
  if (!quote) return "Pay";
  const due = amountDueCents(quote);
  return due > 0 ? `Pay ${money(due)}` : "Place order · paid with points";
}

// ---- Apple Pay / Google Pay (Stripe's Express Checkout Element, deferred intent) ----

/**
 * Whether the wallet button sits on top of the drawer's payment area, and whether it can be tapped:
 * - "hidden": signed out, no quote, the choice isn't complete, the card step is open, an older API
 *   (no quote.payment, or no method types), or nothing to pay (points cover it all, which already
 *   pays without a card);
 * - "waiting": shown but not tappable while the total is re-quoted or a payment is under way, so
 *   the wallet sheet can't open on a stale amount or beside a card payment;
 * - "ready": tappable, for exactly the quote's amount due.
 */
export type ExpressPayState = "hidden" | "waiting" | "ready";

export function expressPayState({
  signedIn,
  quote,
  complete,
  quoting,
  busy,
  cardStepOpen,
}: {
  signedIn: boolean;
  quote: ShopQuote | null;
  complete: boolean;
  quoting: boolean;
  busy: boolean;
  cardStepOpen: boolean;
}): ExpressPayState {
  if (!signedIn || !quote || !complete || cardStepOpen) return "hidden";
  if (!expressElementsOptions(quote)) return "hidden";
  return quoting || busy ? "waiting" : "ready";
}

export interface ExpressElementsOptions {
  mode: "payment";
  amount: number;
  currency: "usd";
  paymentMethodTypes: string[];
  onBehalfOf?: string;
}

/**
 * The Elements options for the wallet button, from the quote: the amount due after points, in USD,
 * with the same method types and on_behalf_of as the payment intent the checkout creates (Stripe
 * requires them to match). Null when there's nothing to pay or the API didn't say how to pay.
 */
export function expressElementsOptions(quote: ShopQuote | null): ExpressElementsOptions | null {
  if (!quote || !quote.payment) return null;
  const types = Array.isArray(quote.payment.payment_method_types)
    ? quote.payment.payment_method_types.map(clean).filter(Boolean)
    : [];
  if (!types.length) return null;
  const amount = Math.round(amountDueCents(quote));
  if (!(amount > 0)) return null;
  const options: ExpressElementsOptions = { mode: "payment", amount, currency: "usd", paymentMethodTypes: types };
  const onBehalfOf = clean(quote.payment.on_behalf_of);
  if (onBehalfOf) options.onBehalfOf = onBehalfOf;
  return options;
}

/**
 * Where a bank redirect comes back to after a wallet payment: the same URL the card step builds
 * for the shop (this page, with the order's hash route).
 */
export function walletReturnUrl(location: Pick<Location, "origin" | "pathname" | "search">, returnHash: string): string {
  return `${location.origin}${location.pathname}${location.search}${returnHash}`;
}

/**
 * "Sold by The Tennis Garage · {exchange policy} · Questions? Text the shop", as parts so
 * "Text the shop" can be a link. No policy → that part is left out.
 */
export function sellerTrustParts(seller: Pick<ShopSeller, "name" | "exchange_policy">): string[] {
  const parts = [`Sold by ${clean(seller.name) || "the shop"}`];
  const policy = clean(seller.exchange_policy);
  if (policy) parts.push(policy.replace(/[.\s]+$/, ""));
  parts.push("Questions? Text the shop");
  return parts;
}

export function sellerTrustLine(seller: Pick<ShopSeller, "name" | "exchange_policy">): string {
  return `${sellerTrustParts(seller).join(" · ")}.`;
}

const ERRORS: Record<string, string> = {
  string_required: "Choose a string for your racket.",
  string_not_available: "That string isn't available any more. Choose another.",
  gauge_required: "Choose a gauge for that string.",
  gauge_not_stocked: "The shop doesn't have that gauge. Choose another.",
  invalid_tension_lbs: "Choose a tension between 40 and 70 lbs.",
  unstrung_with_string: "Choose a string or Unstrung, not both.",
  invalid_unstrung: "Choose a string or Unstrung.",
  hybrid_not_available: "Hybrid setups aren't available for new rackets.",
  one_string_job_per_racket: "One string per racket.",
  string_category_mismatch: "That string isn't available for this racket. Choose another.",
  racket_not_found: "This racket isn't available any more.",
  racket_grip_size_unavailable: "That grip size just sold out. Choose another.",
  racket_grip_size_not_offered: "That grip size isn't available. Choose another.",
  racket_grip_size_required: "Choose a grip size.",
  too_many_rackets: "That's more than the shop has.",
  insufficient_points: "You don't have that many points any more.",
  wallet_more_than_total: "That's more than this order costs.",
  invalid_points_to_use: "Points can only be used in whole rewards.",
  loyalty_not_enabled: "This shop isn't taking points right now.",
  player_phone_invalid: "Add a mobile number to your profile so the shop can text you when it's ready.",
  payment_method_unavailable: "That card can't be used. Choose another way to pay.",
  checkout_payment_setup_failed: "We couldn't start the payment. Try again.",
};

/** Points errors: the drawer turns points off and quotes again. */
export const POINTS_ERRORS = new Set(["insufficient_points", "wallet_more_than_total", "invalid_points_to_use", "loyalty_not_enabled"]);

export function errorCode(error: unknown): string {
  const detail = (error as { data?: { detail?: unknown } } | null)?.data?.detail;
  return typeof detail === "string" ? detail : "";
}

/** The API's error code in plain words; anything unknown gets a general message. */
export function checkoutErrorText(error: unknown, fallback = "Something went wrong. Try again."): string {
  const code = errorCode(error);
  if (code && ERRORS[code]) return ERRORS[code];
  const status = Number((error as { status?: number } | null)?.status);
  if (!status) return "Check your connection and try again.";
  return fallback;
}

// ---- The payment footer (Shop V1 mobile polish) ----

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
 * Collapse the summary to "Total $X · details ▾" when its Total line would sit below the visible
 * part of the drawer's body (measured with the rows shown and the body scrolled to the top).
 */
export function shouldCollapseSummary({ totalBottom, visibleBottom }: { totalBottom: number; visibleBottom: number }): boolean {
  if (!Number.isFinite(totalBottom) || !Number.isFinite(visibleBottom)) return false;
  return totalBottom > visibleBottom + 1;
}
