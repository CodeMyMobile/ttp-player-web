import { request } from "./http";

export type PayLinkAccountStatus = "hidden" | "login_available" | "linked";

export interface RestringingPayLinkAccount {
  eligible: boolean;
  status: PayLinkAccountStatus;
}

export interface RestringingPayLinkVendor {
  name: string;
  address: string | null;
  phone: string | null;
  hours: string | Record<string, string | null | undefined> | null;
}

export interface RestringingPayLinkItem {
  id: number;
  item_type?: "restring" | "custom" | "racket";
  label?: string | null;
  item_qty?: number | null;
  racket_make_model?: string | null;
  service_tier_name?: string | null;
  string_description?: string | null;
  /** For a shop's-choice service: the strings this shop stocks in that service's category. */
  service_strings?: string[] | null;
  gauge?: string | null;
  tension_lbs_mains?: number | null;
  tension_lbs_crosses?: number | null;
  advice_requested?: boolean;
  unit_price_cents?: number;
  /** The string (or goods) part of unit_price_cents; on a restring the rest is stringing labor. */
  taxable_unit_cents?: number | null;
  /** Set when the item is an add-on the player bought here at its bundle price. */
  add_on_offer_id?: number | null;
  /** A new racket the player's coach ordered: its grip and photo. */
  grip_size?: string | null;
  image_url?: string | null;
  /** A string job bought with a new racket: labor is free, unit_price_cents is the string only. */
  labor_waived?: boolean;
}

/** A product the shop sells at a bundle price alongside a restring. */
export interface RestringingPayLinkAddOnOffer {
  id: number;
  name: string;
  description: string | null;
  regular_price_cents: number;
  bundle_price_cents: number;
  taxable: boolean;
  /** The product's photo, when the shop added one. */
  image_url?: string | null;
}

export interface RestringingPayLinkOrder {
  id: number;
  customer_first_name: string;
  masked_phone: string | null;
  payment_status: string;
  fulfillment_status: string;
  subtotal_cents: number;
  discount_label?: string | null;
  discount_type?: "percent" | "fixed" | null;
  discount_value?: number | null;
  discount_amount_cents?: number | null;
  /** True when the player applied the discount here with a code and can still take it off. */
  discount_removable?: boolean;
  /** The coach's commission, given to the player as a discount. Comes off after any other discount. */
  coach_discount_cents?: number | null;
  /** A coach buying for themselves: coach_discount_cents is the shop's coach discount, not a commission. */
  is_coach_purchase?: boolean;
  coach_purchase_discount_pct?: number | null;
  ordered_by_coach_name?: string | null;
  tax_cents: number;
  /** What's left to pay, after any points and store credit below. */
  total_cents: number;
  wallet_points_used?: number | null;
  wallet_points_cents?: number | null;
  wallet_credit_cents?: number | null;
  /** The player's points and credit at this shop, while this order can take them. Not counting what's on the order. */
  wallet?: RestringingPayLinkWallet | null;
  /** Points this order will earn when it's collected; 0 or absent when it earns none. */
  points_to_earn?: number | null;
  items: RestringingPayLinkItem[];
}

export interface RestringingPayLinkWallet {
  loyalty_enabled: boolean;
  points: number;
  redeemable_points: number;
  redeem_block_points: number;
  redeem_block_cents: number;
  points_to_next_reward: number;
  credit_cents: number;
}

export interface RestringingPayLinkSummary {
  order: RestringingPayLinkOrder;
  vendor: RestringingPayLinkVendor;
  account_link: RestringingPayLinkAccount;
  /** Offered while the order is unpaid and has a restring; absent from older APIs. */
  add_on_offers?: RestringingPayLinkAddOnOffer[];
}

export const isRestringingPayLinkPaid = (summary?: Pick<RestringingPayLinkSummary, "order"> | null) =>
  summary?.order.payment_status === "paid";

export interface RestringingPayLinkCheckout {
  client_secret: string;
  stripe_account_id?: string | null;
}

export interface PayLinkSpecTile {
  label: string;
  value: string;
  sublabel: string;
  pending: boolean;
}

const encodeToken = (token: string) => encodeURIComponent(token.trim());

export const getRestringingPayLink = (token: string, authToken?: string | null) =>
  request<RestringingPayLinkSummary>(`/restringing/pay-links/${encodeToken(token)}`, {
    token: authToken || undefined,
    authScheme: "Token",
  });

export interface CreateRestringingPayLinkCheckoutOptions {
  paymentMethodId?: string | null;
}

export const createRestringingPayLinkCheckout = (
  token: string,
  authToken?: string | null,
  options: CreateRestringingPayLinkCheckoutOptions = {},
) =>
  request<RestringingPayLinkCheckout>(`/restringing/pay-links/${encodeToken(token)}/checkout`, {
    method: "POST",
    token: authToken || undefined,
    authScheme: "Token",
    body: options.paymentMethodId ? { payment_method_id: options.paymentMethodId } : undefined,
  });

export const applyRestringingPayLinkDiscountCode = (
  token: string,
  code: string,
  authToken?: string | null,
) =>
  request<RestringingPayLinkSummary>(`/restringing/pay-links/${encodeToken(token)}/discount`, {
    method: "POST",
    token: authToken || undefined,
    authScheme: "Token",
    body: { code: code.trim() },
  });

export const removeRestringingPayLinkDiscountCode = (token: string, authToken?: string | null) =>
  request<RestringingPayLinkSummary>(`/restringing/pay-links/${encodeToken(token)}/discount`, {
    method: "DELETE",
    token: authToken || undefined,
    authScheme: "Token",
  });

/** Puts points (whole reward blocks) and store credit toward the order; 0 takes them off. Covering the whole order pays it. */
export const setRestringingPayLinkWallet = (
  token: string,
  values: { points: number; credit_cents: number },
  authToken?: string | null,
) =>
  request<RestringingPayLinkSummary>(`/restringing/pay-links/${encodeToken(token)}/wallet`, {
    method: "PUT",
    token: authToken || undefined,
    authScheme: "Token",
    body: values,
  });

export interface PayLinkWalletOptions {
  fullTotalCents: number;
  pointsOn: number;
  creditOn: number;
  availablePoints: number;
  availableCredit: number;
  blockPoints: number;
  blockCents: number;
  /** The most points that fit: whole blocks, no more than they have or the order costs. */
  maxPoints: number;
}

/**
 * What the player can put toward this order. What's already on it was taken
 * from their balance, so it counts as theirs to move. Null when the order
 * can't take points or credit.
 */
export const payLinkWalletOptions = (order: RestringingPayLinkOrder): PayLinkWalletOptions | null => {
  const wallet = order.wallet;
  if (!wallet) return null;
  const pointsOn = Number(order.wallet_points_used || 0);
  const pointsCentsOn = Number(order.wallet_points_cents || 0);
  const creditOn = Number(order.wallet_credit_cents || 0);
  const blockPoints = Math.max(1, Number(wallet.redeem_block_points || 100));
  const blockCents = Number(wallet.redeem_block_cents || 0);
  const fullTotalCents = Number(order.total_cents || 0) + pointsCentsOn + creditOn;
  const availablePoints = Number(wallet.redeemable_points || 0) + pointsOn;
  const availableCredit = Number(wallet.credit_cents || 0) + creditOn;
  const blocksThatFit = blockCents > 0 ? Math.floor(fullTotalCents / blockCents) : 0;
  const maxPoints = Math.min(Math.floor(availablePoints / blockPoints), blocksThatFit) * blockPoints;
  return { fullTotalCents, pointsOn, creditOn, availablePoints, availableCredit, blockPoints, blockCents, maxPoints };
};

export interface PayLinkWalletPlan {
  points: number;
  pointsCents: number;
  creditCents: number;
  /** Points and credit pay the whole order: confirm before applying, since applying pays it. */
  coversAll: boolean;
}

/** Points chosen, and store credit on or off: credit takes as much as is left after the points. */
export const planPayLinkWallet = (
  options: PayLinkWalletOptions,
  choice: { points: number; useCredit: boolean },
): PayLinkWalletPlan => {
  const points = Math.max(0, Math.min(options.maxPoints, Math.floor(choice.points / options.blockPoints) * options.blockPoints));
  const pointsCents = (points / options.blockPoints) * options.blockCents;
  const creditCents = choice.useCredit ? Math.max(0, Math.min(options.availableCredit, options.fullTotalCents - pointsCents)) : 0;
  return { points, pointsCents, creditCents, coversAll: options.fullTotalCents > 0 && pointsCents + creditCents >= options.fullTotalCents };
};

const WALLET_ERRORS: Record<string, string> = {
  insufficient_points: "You don't have that many points any more.",
  insufficient_credit: "You don't have that much store credit any more.",
  wallet_more_than_total: "That's more than this order costs.",
  payment_in_progress: "A payment is already going through. Try again in a minute.",
  order_not_unpaid: "This order has already been paid.",
  order_already_paid: "This order has already been paid.",
  loyalty_not_enabled: "This shop isn't taking points right now.",
  payment_link_expired: "This payment link has expired.",
  payment_link_not_payable: "This order can no longer be changed.",
};

/** "You'll earn 48 points when you collect it.", or null when the order earns none. */
export const payLinkPointsToEarnLine = (order: Pick<RestringingPayLinkOrder, "points_to_earn">) => {
  const points = Number(order.points_to_earn || 0);
  return points > 0 ? `You'll earn ${points} point${points === 1 ? "" : "s"} when you collect it.` : null;
};

/** What to tell the player when using points or credit fails. */
export const payLinkWalletErrorMessage = (error: unknown) => {
  const detail = (error as { data?: { detail?: unknown } } | null)?.data?.detail;
  return (typeof detail === "string" && WALLET_ERRORS[detail]) || "Your points and credit could not be updated. Try again.";
};

/** Sets how many of an add-on the player is buying; 0 takes it off. Returns the repriced order. */
export const setRestringingPayLinkAddOnQuantity = (
  token: string,
  offerId: number,
  quantity: number,
  authToken?: string | null,
) =>
  request<RestringingPayLinkSummary>(`/restringing/pay-links/${encodeToken(token)}/add-ons/${offerId}`, {
    method: "PUT",
    token: authToken || undefined,
    authScheme: "Token",
    body: { quantity },
  });

/** How many of this offer are on the order now. */
export const addOnQuantity = (summary: Pick<RestringingPayLinkSummary, "order">, offerId: number) =>
  summary.order.items
    .filter((item) => Number(item.add_on_offer_id) === offerId)
    .reduce((count, item) => count + Number(item.item_qty || 0), 0);

const ADD_ON_ERRORS: Record<string, string> = {
  add_on_offer_not_found: "That offer has just ended.",
  add_on_needs_a_restring: "This offer comes with a restring.",
  invalid_add_on_quantity: "Choose how many you'd like.",
  payment_link_not_payable: "This order can no longer be changed.",
  payment_link_expired: "This payment link has expired.",
};

/** What to tell the player when changing an add-on fails. */
export const payLinkAddOnErrorMessage = (error: unknown) => {
  const detail = (error as { data?: { detail?: unknown } } | null)?.data?.detail;
  return (typeof detail === "string" && ADD_ON_ERRORS[detail]) || "Your order could not be updated. Try again.";
};

const DISCOUNT_CODE_ERRORS: Record<string, string> = {
  discount_code_required: "Enter a discount code.",
  discount_code_invalid: "That code isn't valid for this shop.",
  discount_code_attempts_exceeded: "Too many tries. Ask the shop to apply your discount.",
  discount_already_applied: "This order already has a discount.",
  discount_not_removable: "This discount was added by the shop and can't be removed here.",
  payment_link_not_payable: "This order can no longer be changed.",
  payment_link_expired: "This payment link has expired.",
};

/** What to tell the player when applying or removing a code fails. */
export const payLinkDiscountErrorMessage = (error: unknown) => {
  const detail = (error as { data?: { detail?: unknown } } | null)?.data?.detail;
  return (typeof detail === "string" && DISCOUNT_CODE_ERRORS[detail]) || "The discount could not be updated. Try again.";
};

export const formatPayLinkMoney = (cents: number | null | undefined) => {
  const amount = Number.isFinite(Number(cents)) ? Number(cents) : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount / 100);
};

export const buildVendorTelHref = (phone: string | null | undefined) => {
  if (!phone) return "";
  const normalized = phone.replace(/[^\d+]/g, "");
  return normalized ? `tel:${normalized}` : "";
};

const VENDOR_HOUR_DAYS: Array<[string, string]> = [
  ["mon", "Mon"],
  ["tue", "Tue"],
  ["wed", "Wed"],
  ["thu", "Thu"],
  ["fri", "Fri"],
  ["sat", "Sat"],
  ["sun", "Sun"],
];

export const formatVendorHours = (
  hours: RestringingPayLinkVendor["hours"],
) => {
  if (!hours) return "";
  if (typeof hours === "string") return hours.trim();
  if (typeof hours !== "object") return "";

  return VENDOR_HOUR_DAYS
    .map(([key, label]) => {
      const value = hours[key];
      return typeof value === "string" && value.trim()
        ? `${label} ${value.trim()}`
        : "";
    })
    .filter(Boolean)
    .join(" · ");
};

const formatTension = (mains: number | null | undefined, crosses: number | null | undefined) => {
  if (mains == null && crosses == null) return "TBD";
  if (mains == null) return `- / ${crosses}`;
  if (crosses == null || Number(mains) === Number(crosses)) return String(Number(mains));
  return `${Number(mains)} / ${Number(crosses)}`;
};

export const getItemSpecs = (item: Pick<
  RestringingPayLinkItem,
  "item_type" | "advice_requested" | "gauge" | "tension_lbs_mains" | "tension_lbs_crosses" | "labor_waived"
>): PayLinkSpecTile[] => {
  if (item.item_type === "custom" || item.item_type === "racket") return [];
  if (item.advice_requested) {
    // A new racket is already at the shop: there is no drop-off to agree specs at.
    return [{ label: "Specs", value: "TBD", sublabel: item.labor_waived ? "set by the stringer" : "at drop-off", pending: true }];
  }

  return [
    {
      label: "Tension",
      value: formatTension(item.tension_lbs_mains, item.tension_lbs_crosses),
      sublabel: "lbs",
      pending: false,
    },
    {
      label: "Gauge",
      value: item.gauge || "TBD",
      sublabel: "",
      pending: false,
    },
  ];
};

/** An order for a new racket the player's coach chose for them, rather than a restring. */
export const isRacketSale = (items: Pick<RestringingPayLinkItem, "item_type">[] | null | undefined) =>
  (items || []).some((item) => item.item_type === "racket");

/** The bold line for an item on the pay link. */
export const payLinkItemTitle = (item: RestringingPayLinkItem) => {
  if (item.item_type === "racket") return item.label || "New racket";
  if (item.item_type === "custom") return item.label || "Custom item";
  return item.service_tier_name || "Racket service";
};

export interface PayLinkCostLine {
  label: string;
  cents: number;
}

/**
 * The invoice's lines above the subtotal: stringing labor and string for the restrings,
 * then every other item. Empty when the API didn't say each line's string part
 * (taxable_unit_cents), so the invoice never shows a split it can't back up.
 */
export const payLinkCostLines = (items: RestringingPayLinkItem[] | null | undefined): PayLinkCostLine[] => {
  const all = items || [];
  const restrings = all.filter((item) => (item.item_type || "restring") === "restring" && !item.add_on_offer_id);
  if (restrings.some((item) => item.taxable_unit_cents === undefined || item.taxable_unit_cents === null)) return [];
  const lines: PayLinkCostLine[] = [];
  if (restrings.length) {
    const count = restrings.reduce((sum, item) => sum + Number(item.item_qty || 1), 0);
    const split = restrings.reduce((sum, item) => {
      const qty = Number(item.item_qty || 1);
      const unit = Number(item.unit_price_cents || 0);
      const string = Math.min(unit, Math.max(0, Number(item.taxable_unit_cents || 0)));
      return { labor: sum.labor + (unit - string) * qty, string: sum.string + string * qty };
    }, { labor: 0, string: 0 });
    const times = count > 1 ? ` × ${count}` : "";
    lines.push({ label: `Stringing${times}`, cents: split.labor });
    if (split.string > 0) lines.push({ label: `${count > 1 ? "Strings" : "String"}${times}`, cents: split.string });
  }
  all
    .filter((item) => !restrings.includes(item))
    .forEach((item) => {
      const qty = Number(item.item_qty || 1);
      lines.push({ label: `${payLinkItemTitle(item)}${qty > 1 ? ` × ${qty}` : ""}`, cents: Number(item.unit_price_cents || 0) * qty });
    });
  return lines;
};

/** The line under it. */
export const payLinkItemDetail = (item: RestringingPayLinkItem) => {
  if (item.item_type === "racket") return "New racket, picked up at the shop";
  if (item.item_type === "custom") return `Qty ${item.item_qty || 1}`;
  return `${item.racket_make_model || "Racket"} · ${item.string_description || "String to confirm"}`;
};

export const shouldShowAccountPrompt = (account: RestringingPayLinkAccount | null | undefined) =>
  Boolean(account?.eligible && account.status === "login_available");

export const isPayLinkDemoMode = (search: string | URLSearchParams | null | undefined) => {
  const params = search instanceof URLSearchParams
    ? search
    : new URLSearchParams(search || "");
  return params.get("demo") === "1";
};
