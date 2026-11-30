/**
 * Points on home (VITE_HOME_POINTS). Every number the home pieces use lives here, as a
 * fallback only: the API's values win wherever it sends them (the wallet's point value
 * and reward block from GET /player/restringing/vendors/:id/wallet, the match rules
 * from GET /player/restringing/match-points). Change these and nothing breaks; change
 * the backend and home follows it.
 */
export const POINTS_CONFIG = {
  /** What one point is worth, in cents (5¢: 100 points = $5). */
  pointValueCents: 5,
  /** Points are used in blocks of this many... */
  rewardBlockPoints: 100,
  /** ...each worth this much off. */
  rewardBlockCents: 500,
  /** Organising a match that gets played. */
  hostPoints: 25,
  /** Playing in one. */
  playerPoints: 5,
  /** Matches a month that earn, for organising and for playing, each. */
  monthlyMatchCap: 8,
  /** Points earned per $1 spent at the shop. */
  pointsPerDollar: 1,
  /** Show "N points expire {date}" when the soonest expiry is this close. */
  expiryWarningDays: 30,
} as const;

/** localStorage keys, each read and written inside try/catch. */
export const POINTS_STORAGE = {
  /** The balance last seen on home, for the "+25 points" toast. */
  lastSeen: "ttp_points_last_seen",
  /** The one-time intro banner, once dismissed. */
  introDismissed: "ttp_points_intro_dismissed",
} as const;
