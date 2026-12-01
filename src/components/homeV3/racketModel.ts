// Home v3's "Your racket": shown only when a racket is due a restring. Due means at least
// RESTRING_DUE_MATCHES matches since its last restring was picked up, or RESTRING_DUE_DAYS
// days (whichever comes first). Matches are all the player's matches since then: a match
// isn't tied to a racket. Pure, so it's tested.

export const RESTRING_DUE_MATCHES = 8;
export const RESTRING_DUE_DAYS = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface RacketDue {
  due: boolean;
  /** Past the rule: more matches, or more days, than it takes to be due. */
  overdue?: boolean;
  /** 0–100: how far towards due, the larger of matches and days. */
  percent: number;
  matches: number;
  days: number;
}

/** How far a racket is towards its next restring, from matches played and days since. */
export const racketDue = (
  { matches, since, now = Date.now() }: { matches: number; since: string | null; now?: number },
  rule: { matches: number; days: number } = { matches: RESTRING_DUE_MATCHES, days: RESTRING_DUE_DAYS },
): RacketDue | null => {
  const sinceMs = since ? Date.parse(since) : NaN;
  if (!Number.isFinite(sinceMs)) return null;
  const played = Math.max(0, Math.floor(Number(matches) || 0));
  const days = Math.max(0, Math.floor((now - sinceMs) / DAY_MS));
  const share = Math.max(played / rule.matches, days / rule.days);
  return {
    due: played >= rule.matches || days >= rule.days,
    overdue: played > rule.matches || days > rule.days,
    percent: Math.min(100, Math.round(share * 100)),
    matches: played,
    days,
  };
};

/** "11 matches since your last restring", or the days when that's what made it due. */
export const sinceLine = (state: RacketDue): string => {
  const since =
    state.matches > 0 || state.days < RESTRING_DUE_DAYS
      ? `${state.matches} match${state.matches === 1 ? "" : "es"} since your last restring`
      : `${state.days} days since your last restring`;
  return state.overdue ? `Overdue · ${since}` : since;
};

/** The bar's label: progress towards the due rule, never "string wear" (we don't measure it). */
export const progressLabel = (state: RacketDue): string =>
  state.due ? "Due for a restring: 100 percent of the way to the restring reminder" : `${state.percent} percent of the way to the restring reminder`;

/** "Ready Thu": the day it'd be ready if dropped off today, from the shop's turnaround. */
export const readyLine = (turnaroundDays: unknown, now: Date = new Date()): string | null => {
  const days = Number(turnaroundDays);
  if (turnaroundDays === null || turnaroundDays === undefined || !Number.isFinite(days) || days < 0) return null;
  if (days === 0) return "Ready today";
  const date = new Date(now.getTime() + days * DAY_MS);
  if (days === 1) return "Ready tomorrow";
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(date);
  return days < 7 ? `Ready ${weekday}` : `Ready ${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date)}`;
};
