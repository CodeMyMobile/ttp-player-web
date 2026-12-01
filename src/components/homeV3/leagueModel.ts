// Home v3's "Your league": one row per league the player plays in (GET /leagues "mine" is
// active memberships only, so a league they only run isn't here), from home's
// useActiveSeasons. "Latest" (results, requests) comes with the backend step.
import type { HomeSeason } from "../../hooks/useHomeStatus";

export interface HomeLeagueRow {
  id: string;
  name: string;
  /** { place: "5th", of: "of 16" }, or null before the season has a table. */
  badge: { place: string; of: string } | null;
  /** "4 of 15 played · 2 weeks left", or "Fixtures aren't out yet". */
  line: string;
  href: string;
}

/** 1st, 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd. */
export const ordinal = (value: number): string => {
  const n = Math.trunc(value);
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
};

const weeksLine = (weeks: number | null): string | null => {
  if (weeks === null || !Number.isFinite(weeks) || weeks < 0) return null;
  if (weeks === 0) return "Ends this week";
  return `${weeks} week${weeks === 1 ? "" : "s"} left`;
};

export const homeLeagueRows = (seasons: HomeSeason[]): HomeLeagueRow[] =>
  seasons.map((season) => {
    const { rank, total, matchesPlayed = 0, matchesTotal = 0, preSeason } = season.enrichment;
    const ranked = !preSeason && Number(rank) > 0 && Number(total) > 0;
    const parts = preSeason
      ? ["Fixtures aren't out yet"]
      : [matchesTotal > 0 ? `${matchesPlayed} of ${matchesTotal} played` : null, weeksLine(season.weeksLeft)];
    return {
      id: season.id,
      name: season.name || "League",
      badge: ranked ? { place: ordinal(Number(rank)), of: `of ${total}` } : null,
      line: parts.filter(Boolean).join(" · "),
      href: `/leagues/${season.id}/dashboard`,
    };
  });

/** "Standings": the one league's table, or the leagues list with several. */
export const standingsHref = (rows: HomeLeagueRow[]): string =>
  rows.length === 1 ? `/leagues/${rows[0].id}/dashboard?section=standings` : "/leagues";
