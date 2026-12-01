// "How points work" on a shop's public page, from the profile's `points` block (ttp-api
// routes/restringing_public.js). Public on purpose: the welcome-points text and email link
// here, and many of those customers have no app login. Pure, so the wording is tested.

const num = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** $5, $12.50. */
export const explainerDollars = (cents) =>
  num(cents) % 100 === 0 ? `$${num(cents) / 100}` : `$${(num(cents) / 100).toFixed(2)}`;

const pointsWord = (count) => `${count} ${count === 1 ? "point" : "points"}`;

/**
 * The section's rows, or null when the shop has no points (or the numbers don't add up),
 * so the page shows nothing rather than something wrong.
 */
export const pointsExplainerRows = (points, shopName = "this shop") => {
  if (!points || typeof points !== "object") return null;
  const perDollar = num(points.points_per_dollar);
  const block = num(points.redeem_block_points);
  const blockCents = num(points.redeem_block_cents) || block * num(points.point_value_cents);
  if (perDollar <= 0 || block <= 0 || blockCents <= 0) return null;

  const rows = [
    {
      key: "earn",
      title: "Earn as you spend",
      detail: `${pointsWord(perDollar)} for every $1 you spend at ${shopName}.`,
    },
    {
      key: "use",
      title: `${pointsWord(block)} is ${explainerDollars(blockCents)} off`,
      detail: "Use them at the counter, when you pay by link, or in The Tennis Plan app. They work alongside discount codes.",
    },
  ];

  const match = points.match_points;
  if (match && num(match.host_points) > 0) {
    const cap = num(match.monthly_cap);
    rows.push({
      key: "matches",
      title: "Earn by playing",
      detail:
        `Organise a match in The Tennis Plan app and earn ${pointsWord(num(match.host_points))} once it's played, ` +
        `or ${pointsWord(num(match.player_points))} for playing in one` +
        (cap > 0 ? `, for up to ${cap} matches a month each.` : "."),
    });
  }

  const months = num(points.points_expiry_months);
  rows.push({
    key: "expiry",
    title: "Your balance",
    detail:
      (months > 0 ? `Points last ${months} ${months === 1 ? "month" : "months"}. ` : "") +
      "Your balance shows on your pickup text and in the app.",
  });
  return rows;
};
