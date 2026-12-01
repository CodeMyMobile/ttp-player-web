// Home v3's "Up next" card, from home v2's buildUpNext (the week's bookings, soonest first),
// so the card, the My Week tab and the "You're in" pills read one list. Pure, so it's tested.
import type { UpNext, UpNextEntry } from "../../utils/homeUpNext";

type Row = Record<string, unknown>;

export interface UpNextCardModel {
  /** "Up next · Dingles", "Up next · League match", "Up next · Group lesson". */
  label: string;
  /** "Sat · 3:00 PM", "Today · 6:00 PM". */
  when: string;
  /** "Penmar Rec Center · 2 of 8 in", or a lesson's "Liveball 4.5 · Stoner Park". */
  detail: string;
  /** Where the card opens: the match or lesson. */
  href: string | null;
  directionsUrl: string | null;
  /** A match with open spots: its id, for "Share to fill" (the primary action). */
  shareMatchId: string | null;
  /** "Then Fri 9:00 AM · Chaparal Friday liveball", and where it goes. */
  then: { text: string; href: string | null } | null;
}

const matchRow = (entry: UpNextEntry): Row | null =>
  entry.item.source === "match" && entry.item.raw && typeof entry.item.raw === "object" ? (entry.item.raw as Row) : null;

const formatName = (value: unknown): string | null => {
  const text = typeof value === "string" ? value.trim().replace(/_/g, " ") : "";
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
};

/** The venue's short name: the match's own, or the entry's. */
const venueOf = (entry: UpNextEntry, match: Row | null): string | null => {
  if (entry.venue) return entry.venue;
  if (match && entry.title.startsWith("Match at ")) return entry.title.slice("Match at ".length);
  return null;
};

const spotsIn = (match: Row, entry: UpNextEntry): { line: string | null; open: number } => {
  const limit = Number(match.player_limit);
  if (!Number.isFinite(limit) || limit <= 0) return { line: null, open: 0 };
  const inCount = Math.min(entry.players.length + 1, limit);
  return { line: `${inCount} of ${limit} in`, open: limit - inCount };
};

const thenLine = (entry: UpNextEntry): string => {
  const when = entry.when.replace(" · ", " ");
  const match = matchRow(entry);
  const name = match ? (match.is_league_match === true ? entry.title : venueOf(entry, match) ?? entry.title) : entry.title;
  return `Then ${when} · ${name}`;
};

/** `weather`: "64° sunny" for the hero, placed after the venue, or null (no line for it). */
export const upNextCard = (upNext: UpNext, weather: string | null = null): UpNextCardModel | null => {
  const hero = upNext.hero;
  if (!hero) return null;
  const match = matchRow(hero);
  const league = match?.is_league_match === true;
  const venue = venueOf(hero, match);
  let label: string;
  let detail: string[];
  let shareMatchId: string | null = null;
  if (match) {
    label = `Up next · ${league ? "League match" : formatName(match.match_format ?? match.format) ?? "Match"}`;
    const spots = spotsIn(match, hero);
    detail = [league ? hero.title : null, venue, weather, spots.line].filter((part): part is string => Boolean(part));
    if (!league && spots.open > 0 && match.id != null) shareMatchId = String(match.id);
  } else {
    label = `Up next · ${hero.tag}`;
    detail = [hero.title, venue, weather].filter((part): part is string => Boolean(part));
  }
  const next = upNext.rest[0] ?? null;
  return {
    label,
    when: hero.when,
    detail: detail.join(" · "),
    href: hero.item.href,
    directionsUrl: hero.directionsUrl,
    shareMatchId,
    then: next ? { text: thenLine(next), href: next.item.href } : null,
  };
};
