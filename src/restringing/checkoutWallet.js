// Points and store credit at the player's own checkout. The quote (POST
// /player/restringing/quote) sends the player's wallet at the shop and the order's
// total before them; this works out what the player can put toward it. The API
// checks the same rules again when it quotes and when the order is placed.

const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * What the player can use on an order that costs totalCents (after any code and
 * tax): points in whole reward blocks, no more than they have or the order costs.
 * Null when the shop has nothing for them.
 */
export function checkoutWalletOptions(wallet, totalCents) {
  if (!wallet) return null;
  const blockPoints = Math.max(1, num(wallet.redeem_block_points) || 100);
  const blockCents = num(wallet.redeem_block_cents);
  const blocksThatFit = blockCents > 0 ? Math.floor(num(totalCents) / blockCents) : 0;
  const maxPoints = Math.min(Math.floor(num(wallet.redeemable_points) / blockPoints), blocksThatFit) * blockPoints;
  return {
    blockPoints,
    blockCents,
    maxPoints,
    availableCredit: num(wallet.credit_cents),
    points: num(wallet.points),
    loyaltyEnabled: wallet.loyalty_enabled === true,
    pointsToNextReward: num(wallet.points_to_next_reward),
  };
}

/** Points chosen and credit on or off: credit takes as much as is left after the points. */
export function planCheckoutWallet(options, totalCents, { points = 0, useCredit = false } = {}) {
  if (!options) return { points: 0, pointsCents: 0, creditCents: 0 };
  const chosen = Math.max(0, Math.min(options.maxPoints, Math.floor(num(points) / options.blockPoints) * options.blockPoints));
  const pointsCents = (chosen / options.blockPoints) * options.blockCents;
  const creditCents = useCredit ? Math.max(0, Math.min(options.availableCredit, num(totalCents) - pointsCents)) : 0;
  return { points: chosen, pointsCents, creditCents };
}

export const CHECKOUT_WALLET_ERRORS = {
  invalid_points_to_use: "Points can only be used in whole rewards.",
  invalid_credit_to_use: "That store credit amount isn't valid.",
  insufficient_points: "You don't have that many points any more.",
  insufficient_credit: "You don't have that much store credit any more.",
  wallet_more_than_total: "That's more than this order costs.",
  loyalty_not_enabled: "This shop isn't taking points right now.",
};
