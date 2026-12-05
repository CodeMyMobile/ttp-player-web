/**
 * The sums and wording behind points on home and the /points page. Pure, so they're
 * tested. Inputs are the API's shapes: the wallet from GET
 * /player/restringing/vendors/:id/wallet and the summary from GET
 * /player/restringing/match-points. Config fills in only what the API leaves out.
 */
import { POINTS_CONFIG } from "./config";

export interface PointsWallet {
  vendor_id?: number;
  loyalty_enabled?: boolean;
  points?: number;
  points_value_cents?: number;
  redeem_block_points?: number;
  redeem_block_cents?: number;
  redeemable_points?: number;
  redeemable_cents?: number;
  points_to_next_reward?: number;
  next_expiry?: { expires_at: string; points: number } | null;
  credit_cents?: number;
  entries?: PointsEntry[];
}

export interface PointsEntry {
  id: number;
  kind: "points" | "credit";
  amount: number;
  reason: string;
  order_id?: number | null;
  expires_at?: string | null;
  created_at?: string | null;
}

export interface MatchPointsSummary {
  enabled: boolean;
  vendor?: { id: number; name: string };
  host_points?: number;
  player_points?: number;
  monthly_cap?: number;
  organised_this_month?: number;
  played_this_month?: number;
  /** Arranging a league match in the app earns too (ttp-api LEAGUE_MATCH_POINTS_ENABLED). */
  league_enabled?: boolean;
}

const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** $5, $12, $84.50. */
export const formatDollars = (cents: number): string =>
  cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;

export const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

/** What a point is worth: the wallet's own value when it has points, else the config. */
export const pointValueCents = (wallet: PointsWallet | null | undefined): number => {
  const points = num(wallet?.points);
  const value = num(wallet?.points_value_cents);
  return points > 0 && value > 0 ? value / points : POINTS_CONFIG.pointValueCents;
};

/** The balance's dollar value: 240 points at 5¢ is 1200 (cents). */
export const pointsToCents = (points: number, wallet?: PointsWallet | null): number =>
  Math.round(num(points) * pointValueCents(wallet));

export interface RewardProgress {
  points: number;
  /** Money off they can use now, in whole reward blocks. */
  readyCents: number;
  /** Points still needed for the next reward. */
  toNext: number;
  /** One reward block, in cents ($5). */
  blockCents: number;
  /** 0-100: how far through the current block. */
  percent: number;
}

/** Progress toward the next $5 off, from the wallet (config only for missing fields). */
export const rewardProgress = (wallet: PointsWallet | null | undefined): RewardProgress => {
  const points = num(wallet?.points);
  const blockPoints = num(wallet?.redeem_block_points) || POINTS_CONFIG.rewardBlockPoints;
  const blockCents = num(wallet?.redeem_block_cents) || POINTS_CONFIG.rewardBlockCents;
  const readyCents = wallet?.redeemable_cents !== undefined
    ? num(wallet.redeemable_cents)
    : Math.floor(points / blockPoints) * blockCents;
  const toNext = wallet?.points_to_next_reward !== undefined
    ? num(wallet.points_to_next_reward)
    : blockPoints - (points % blockPoints);
  const intoBlock = blockPoints - toNext;
  const percent = Math.max(0, Math.min(100, Math.round((intoBlock / blockPoints) * 100)));
  return { points, readyCents, toNext, blockCents, percent };
};

/** No points at all: the "Start earning" state. */
export const isZeroBalance = (wallet: PointsWallet | null | undefined): boolean => num(wallet?.points) <= 0;

/** "50 points expire Feb 13", when the soonest expiry is within the warning window. */
export const expiryLine = (
  wallet: PointsWallet | null | undefined,
  now: Date = new Date(),
  warningDays: number = POINTS_CONFIG.expiryWarningDays,
  locale: string | undefined = undefined,
): string | null => {
  const expiry = wallet?.next_expiry;
  if (!expiry?.expires_at || num(expiry.points) <= 0) return null;
  const at = new Date(expiry.expires_at);
  if (Number.isNaN(at.getTime())) return null;
  const days = (at.getTime() - now.getTime()) / (24 * 60 * 60 * 1000);
  if (days < 0 || days > warningDays) return null;
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric" }).format(at);
  return `${plural(num(expiry.points), "point")} expire ${date}`;
};

/** What each history reason reads as, after "+N points ...". Null: no toast for it. */
const EARNED_REASONS: Record<string, string> = {
  match_organised: "for organising a match",
  match_played: "for playing a match",
  order_earned: "from your Garage order",
  welcome: "as a welcome",
  shop_adjustment: "from The Tennis Garage",
  redemption_reversed: "back from a cancelled order",
};

export const earnedReasonText = (reason: string | null | undefined): string | null =>
  (reason && EARNED_REASONS[reason]) || null;

/**
 * The "+25 points for organising a match" toast, when the balance went up since it was
 * last seen and the newest change was an earning (never a redemption or an expiry).
 * Null otherwise, and the first time (nothing seen yet).
 */
export const earnedToast = (
  lastSeen: number | null,
  wallet: PointsWallet | null | undefined,
): string | null => {
  if (lastSeen === null || !wallet) return null;
  const points = num(wallet.points);
  const delta = points - lastSeen;
  if (delta <= 0) return null;
  const newest = (wallet.entries || []).find((entry) => entry.kind === "points");
  if (!newest || num(newest.amount) <= 0) return null;
  const reason = earnedReasonText(newest.reason);
  return `+${plural(delta, "point")}${reason ? ` ${reason}` : ""}`;
};

/**
 * "You're organising: earn 25 points once it's played with at least 1 other player", on
 * a match the viewer hosts, while match points are on and they're under the monthly cap.
 * Every number from the API's match-points summary. Null otherwise.
 */
export const organiserStrip = (
  summary: MatchPointsSummary | null | undefined,
  match: { hosting: boolean; singles: boolean },
): string | null => {
  if (!summary?.enabled || !match.hosting) return null;
  const cap = num(summary.monthly_cap);
  if (cap > 0 && num(summary.organised_this_month) >= cap) return null;
  const others = match.singles ? "1 other player" : "3 other players";
  return `You're organising: earn ${num(summary.host_points)} points once it's played with at least ${others}`;
};

/**
 * The league Arrange screen's line: "Arrange it here and earn 25 points at The Tennis Garage
 * once the result is in. Alex earns 5 for picking a time." Null while league match points
 * are off, or once this month's organising points are all earned.
 */
export const leagueArrangeLine = (
  summary: MatchPointsSummary | null | undefined,
  opponentFirstName: string,
): string | null => {
  if (!summary?.enabled || !summary.league_enabled) return null;
  const cap = num(summary.monthly_cap);
  if (cap > 0 && num(summary.organised_this_month) >= cap) return null;
  const shop = summary.vendor?.name || "the shop";
  const opponent = opponentFirstName ? ` ${opponentFirstName} earns ${num(summary.player_points)} for picking a time.` : "";
  return `Arrange it here and earn ${num(summary.host_points)} points at ${shop} once the result is in.${opponent}`;
};

/**
 * The league page's Schedule line: "Arrange your matches here and earn 25 points each at
 * The Tennis Garage once the result is in." Same conditions as leagueArrangeLine.
 */
export const leagueSchedulePointsLine = (summary: MatchPointsSummary | null | undefined): string | null => {
  if (!leagueArrangeLine(summary, "")) return null;
  const shop = summary?.vendor?.name || "the shop";
  return `Arrange your matches here and earn ${num(summary?.host_points)} points each at ${shop} once the result is in.`;
};

/** Earned by doing something: welcome points and shop adjustments don't count. */
const EARNED_BY_ACTION = new Set(["match_organised", "match_played", "order_earned"]);

/** The intro banner: until dismissed, and until the player has earned points themselves. */
export const showIntroBanner = ({
  dismissed,
  wallet,
}: {
  dismissed: boolean;
  wallet: PointsWallet | null | undefined;
}): boolean => {
  if (dismissed) return false;
  return !(wallet?.entries || []).some((entry) => entry.kind === "points" && EARNED_BY_ACTION.has(entry.reason) && num(entry.amount) > 0);
};

export interface EarnWay {
  key: "organise" | "play" | "league" | "shop";
  title: string;
  detail: string;
}

/** The "How to earn" list, from the API's match-points summary where it has one. */
export const howToEarn = (summary: MatchPointsSummary | null | undefined, shopName = "The Tennis Garage"): EarnWay[] => {
  const host = num(summary?.host_points) || POINTS_CONFIG.hostPoints;
  const player = num(summary?.player_points) || POINTS_CONFIG.playerPoints;
  const cap = num(summary?.monthly_cap) || POINTS_CONFIG.monthlyMatchCap;
  const ways: EarnWay[] = [];
  if (summary?.enabled) {
    ways.push({
      key: "organise",
      title: "Organise a match",
      detail: `+${host} points once it's played, for up to ${cap} matches a month`,
    });
    ways.push({
      key: "play",
      title: "Play in a match",
      detail: `+${player} points each, for up to ${cap} matches a month`,
    });
    if (summary.league_enabled) {
      ways.push({
        key: "league",
        title: "Arrange a league match",
        detail: `+${host} points when you arrange it in the app and the result is in`,
      });
    }
  }
  ways.push({
    key: "shop",
    title: `Shop at ${shopName}`,
    detail: `${plural(POINTS_CONFIG.pointsPerDollar, "point")} for every $1 you spend`,
  });
  return ways;
};

/**
 * The full rules for match points, as ttp-api's matchPoints service applies them (the hourly
 * sweep): only while a shop funds them.
 */
export const matchPointsRules = (summary: MatchPointsSummary | null | undefined): string[] => {
  if (!summary?.enabled) return [];
  const cap = num(summary.monthly_cap) || POINTS_CONFIG.monthlyMatchCap;
  return [
    "A match counts 24 hours after it starts, unless it was cancelled. No score is needed.",
    "Singles needs at least 1 other player; doubles and group matches need at least 3.",
    "Those players need their own account with a phone number, made at least 7 days before the match.",
    "If anyone answers no to the \"Still on?\" text, the match doesn't count.",
    summary.league_enabled
      ? "League matches count when they're arranged in the app with Arrange, and the result is logged after that. A result entered on its own doesn't earn."
      : "League matches don't earn match points.",
    `Up to ${cap} matches a month earn points for hosting, and up to ${cap} for playing.`,
    "We'll text you when your points land. A match cancelled later takes them back.",
  ];
};
