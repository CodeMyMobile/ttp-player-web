// Home v3's "Your league": one row per league the player plays in (GET /leagues "mine" is
// active memberships only, so a league they only run isn't here), from home's
// useActiveSeasons. "Latest" (results, requests) comes with the backend step.
import type { HomeSeason } from "../../hooks/useHomeStatus";

export interface HomeLeagueRow {
  id: string;
  /** The league's full name, for labels. */
  name: string;
  /** "4.5 · Fall Flex", "Women's 3.5–4.0 · Fall Flex": no "League" or year. */
  shortName: string;
  /** { place: "5th", of: "of 16" }, or { place: "8", of: "to play" } before their first match;
   *  null before the season has a table. */
  badge: { place: string; of: string; label: string } | null;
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

/**
 * The league's name for home's list: without "League" or a year, and the level (with anything
 * before it, like "Women's") set off with a dot. "4.5 Fall Flex League" -> "4.5 · Fall Flex",
 * "Women's 3.5–4.0 Fall Flex League 2026" -> "Women's 3.5–4.0 · Fall Flex". A name without a
 * level just loses "League" and the year. The league's own page keeps the full name.
 */
export const shortLeagueName = (name: string): string => {
  const trimmed = name
    .replace(/\b(19|20)\d{2}\b/g, "")
    .replace(/\bleague\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const match = trimmed.match(/^(.*?\d\.\d+(?:\s*[–-]\s*\d\.\d+)?\+?)\s+(.+)$/);
  return (match ? `${match[1]} · ${match[2]}` : trimmed) || name;
};

const weeksLine = (weeks: number | null): string | null => {
  if (weeks === null || !Number.isFinite(weeks) || weeks < 0) return null;
  if (weeks === 0) return "Ends this week";
  return `${weeks} week${weeks === 1 ? "" : "s"} left`;
};

export const homeLeagueRows = (seasons: HomeSeason[]): HomeLeagueRow[] =>
  seasons.map((season) => {
    const { rank, total, matchesPlayed = 0, matchesTotal = 0, preSeason } = season.enrichment;
    // Before their first match a place means nothing (everyone's tied): say what's left.
    const toPlay = !preSeason && matchesPlayed === 0 && matchesTotal > 0;
    const ranked = !preSeason && !toPlay && Number(rank) > 0 && Number(total) > 0;
    const parts = preSeason
      ? ["Fixtures aren't out yet"]
      : [matchesTotal > 0 ? `${matchesPlayed} of ${matchesTotal} played` : null, weeksLine(season.weeksLeft)];
    return {
      id: season.id,
      name: season.name || "League",
      shortName: shortLeagueName(season.name || "League"),
      badge: toPlay
        ? { place: String(matchesTotal), of: "to play", label: `${matchesTotal} to play` }
        : ranked
          ? { place: ordinal(Number(rank)), of: `of ${total}`, label: `${ordinal(Number(rank))} of ${total}` }
          : null,
      line: parts.filter(Boolean).join(" · "),
      href: `/leagues/${season.id}/dashboard`,
    };
  });

/** "Standings": the one league's table, or the leagues list with several. */
export const standingsHref = (rows: HomeLeagueRow[]): string =>
  rows.length === 1 ? `/leagues/${rows[0].id}/dashboard?section=standings` : "/leagues";
