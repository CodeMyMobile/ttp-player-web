// The create-match screen's line about points: where the player's points stand at
// the shop that funds match points, and what organising earns. From GET
// /player/restringing/match-points (ttp-api matchPointsSummary). Pure, so it's tested.

const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const dollars = (cents) => (num(cents) % 100 === 0 ? `$${num(cents) / 100}` : `$${(num(cents) / 100).toFixed(2)}`);
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : /(s|x|z|ch|sh)$/.test(word) ? "es" : "s"}`;

/**
 * { balance, earn } for the screen, or null when match points are off. balance is
 * null when the player has no points there yet. matchCount: how many matches this
 * create makes.
 */
export function matchPointsLine(summary, matchCount = 1) {
  if (!summary || summary.enabled !== true) return null;
  const shop = summary.vendor?.name || "the shop";
  const wallet = summary.wallet || {};
  const points = num(wallet.points);
  const hostPoints = num(summary.host_points);
  const cap = num(summary.monthly_cap);
  const remaining = Math.max(0, cap - num(summary.organised_this_month));

  let balance = null;
  if (points > 0) {
    balance = num(wallet.redeemable_cents) > 0
      ? `You have ${plural(points, "point")} at ${shop} · ${dollars(wallet.redeemable_cents)} off to use.`
      : `You have ${plural(points, "point")} at ${shop} · ${num(wallet.points_to_next_reward)} more to your next ${dollars(wallet.redeem_block_cents)} off.`;
  }

  let earn;
  if (cap > 0 && remaining === 0) {
    earn = `You've earned organising points for ${plural(cap, "match")} this month, the most there is. You'll earn them again next month.`;
  } else if (matchCount <= 1) {
    earn = `Organise this match and earn ${hostPoints} ${points > 0 ? "more " : ""}points at ${shop} once it's played.`;
  } else {
    earn = `Organise these matches and earn ${hostPoints} points at ${shop} for each once they're played` +
      (cap > 0 && matchCount > remaining ? ` (up to ${remaining} more this month).` : ".");
  }
  return { balance, earn };
}
