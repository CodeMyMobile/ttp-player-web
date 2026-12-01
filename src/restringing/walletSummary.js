// A player's points and store credit at a shop, as the API sends them
// (GET /player/restringing/wallets and /vendors/:id/wallet), turned into the
// lines the shop page and the profile show. Pure, so it's unit tested.

const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** $5 or $84.50. */
export const walletDollars = (cents) => {
  const value = num(cents);
  return value % 100 === 0 ? `$${value / 100}` : `$${(value / 100).toFixed(2)}`;
};

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Worth showing: the shop has loyalty on, or they hold points or credit. */
export const hasWalletToShow = (wallet) =>
  Boolean(wallet) && (wallet.loyalty_enabled === true || num(wallet.points) > 0 || num(wallet.credit_cents) > 0);

/** { value: "153 points", detail: "$5 off to use" }, or how close they are. Null when points aren't on. */
export const walletPointsParts = (wallet) => {
  if (!wallet || (!wallet.loyalty_enabled && !num(wallet.points))) return null;
  const value = plural(num(wallet.points), "point");
  const detail = num(wallet.redeemable_cents) > 0
    ? `${walletDollars(wallet.redeemable_cents)} off to use`
    : `${num(wallet.points_to_next_reward)} more to your next ${walletDollars(wallet.redeem_block_cents)} off`;
  return { value, detail };
};

/** "153 points · $5 off to use" or "47 points · 53 more to your next $5 off". Null when points aren't on. */
export const walletPointsLine = (wallet) => {
  const parts = walletPointsParts(wallet);
  return parts ? `${parts.value} · ${parts.detail}` : null;
};

/** "$84 store credit", or null without any. */
export const walletCreditLine = (wallet) =>
  num(wallet?.credit_cents) > 0 ? `${walletDollars(wallet.credit_cents)} store credit` : null;

/** "50 points expire Feb 13, 2027", or null. */
export const walletExpiryLine = (wallet, locale = "en-US") => {
  const expiry = wallet?.next_expiry;
  if (!expiry?.expires_at || !num(expiry.points)) return null;
  const date = new Date(expiry.expires_at);
  if (Number.isNaN(date.getTime())) return null;
  const when = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric" }).format(date);
  return `${plural(num(expiry.points), "point")} expire${num(expiry.points) === 1 ? "s" : ""} ${when}`;
};

const ENTRY_LABELS = {
  order_earned: "Earned on an order",
  order_earned_reversed: "Taken back (order refunded)",
  order_redeemed: "Used on an order",
  redemption_reversed: "Given back (order changed or cancelled)",
  consignment_sale: "Your consigned racket sold",
  shop_adjustment: "Added by the shop",
  welcome: "Welcome points",
  expired: "Expired",
  match_organised: "Organised a match",
  match_played: "Played a match",
  match_points_reversed: "Match cancelled",
};

/** One history line: what happened and the change, like "+48 points" or "−$5". */
export const walletEntryLine = (entry) => {
  const amount = num(entry?.amount);
  const base = ENTRY_LABELS[entry?.reason] || "Change";
  const label = entry?.reason === "shop_adjustment" && amount < 0 ? "Taken off by the shop" : base;
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  const size = Math.abs(amount);
  const change = entry?.kind === "credit" ? `${sign}${walletDollars(size)}` : `${sign}${plural(size, "point")}`;
  return { label, change };
};

/**
 * The shop page's slim points line (shop booking v2), before "Details":
 * "192 points · $5 off ready", "45 points · 55 more to $5 off", with " · $12 store credit"
 * when they hold some. Signed out, or no wallet yet: "Earn 1 point per $1 here" from the
 * shop's own settings. Null when the shop doesn't do points and they hold nothing.
 */
export const shopPointsLine = (wallet, shopPoints) => {
  if (wallet && (wallet.loyalty_enabled || num(wallet.points) > 0 || num(wallet.credit_cents) > 0)) {
    const parts = [];
    if (wallet.loyalty_enabled || num(wallet.points) > 0) {
      parts.push(plural(num(wallet.points), "point"));
      parts.push(num(wallet.redeemable_cents) > 0
        ? `${walletDollars(wallet.redeemable_cents)} off ready`
        : `${num(wallet.points_to_next_reward)} more to ${walletDollars(wallet.redeem_block_cents)} off`);
    }
    if (num(wallet.credit_cents) > 0) parts.push(`${walletDollars(wallet.credit_cents)} store credit`);
    return parts.join(" · ");
  }
  const perDollar = num(shopPoints?.points_per_dollar);
  return perDollar > 0 ? `Earn ${plural(perDollar, "point")} per $1 here` : null;
};
