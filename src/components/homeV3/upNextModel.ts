// Home v3's "Up next" card, from home v2's buildUpNext (the week's bookings, soonest first),
// so the card, the My Week tab and the "You're in" pills read one list. Pure, so it's tested.
import type { WeekPerson } from "../../features/myWeek/types";
import { clockRangeLabel, durationHours, positiveMinutes } from "../../utils/timeRange";
import type { UpNext, UpNextEntry } from "../../utils/homeUpNext";
import type { WeatherView } from "./weatherModel";

type Row = Record<string, unknown>;

export interface UpNextAvatar {
  key: string;
  /** The person's id, for their tint when there's no photo. */
  id: string | null;
  name: string;
  photoUrl: string | null;
  /** "SF", for a circle without a photo. */
  initials: string;
}

/** A match's players row: who's in, and how many spots are left. */
export interface UpNextPlayers {
  /** Up to 4, in the match's order. */
  avatars: UpNextAvatar[];
  /** The "+N" bubble: everyone in beyond the avatars shown. 0 = no bubble. */
  more: number;
  /** In, the player included. */
  count: number;
  /** The match's limit, or null when it doesn't say. */
  max: number | null;
  /** Spots still open (0 when full or no limit). */
  open: number;
  /** "7 of 8", the semibold part. */
  countText: string;
  /** " in · 1 spot left", " in · Full", " in". */
  restText: string;
  /** "7 of 8 players in: Samuel, Paul, and 5 others". */
  ariaLabel: string;
}

export interface UpNextCardModel {
  /** "Up next · Dingles", "Up next · League match", "Up next · Group lesson". */
  label: string;
  /**
   * "Sat · 3:00–4:30 PM" when it has an end time; "Sat · 3:00 PM · 1.5 hrs" when it only has a
   * length (a match's duration); else "Sat · 3:00 PM".
   */
  when: string;
  /** "Penmar Rec Center · 64° sunny", or a lesson's "Liveball 4.5 · Stoner Park". */
  detail: string;
  /** The same line in three parts, so the forecast can be drawn with its icon. */
  detailParts: { before: string | null; weather: WeatherView | null; after: string | null };
  /** Where the card opens: the match or lesson. */
  href: string | null;
  /** For a match: who's in, under the detail line. Null otherwise. */
  players: UpNextPlayers | null;
  /** Where the players row goes: the match, at its player list. */
  playersHref: string | null;
  directionsUrl: string | null;
  /** A friendly match with open spots: its id, for Share (the primary action). Null when full. */
  shareMatchId: string | null;
  /** "Invite" when this player hosts the match, else "Share". */
  shareLabel: string;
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

const MAX_AVATARS = 4;

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export const initialsOf = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? "").slice(0, 2);
  return letters.toUpperCase() || "?";
};

/** "Samuel", "Samuel and Paul", "Samuel and 1 other", "Samuel, Paul, and 5 others" (count may exceed the names known). */
const whoIsIn = (names: string[], count: number): string => {
  const shown = names.slice(0, 2);
  const others = Math.max(0, count - shown.length);
  if (!shown.length) return `${count} player${count === 1 ? "" : "s"}`;
  const rest = `${others} other${others === 1 ? "" : "s"}`;
  if (!others) return shown.join(" and ");
  return shown.length === 1 ? `${shown[0]} and ${rest}` : `${shown.join(", ")}, and ${rest}`;
};

/**
 * The players row. The viewer is in, so the count is the others plus them; the roster (from
 * the match, the viewer included) supplies faces, and falls back to the others alone.
 */
export const matchPlayers = (match: Row, entry: UpNextEntry): UpNextPlayers => {
  const limit = Number(match.player_limit);
  const max = Number.isFinite(limit) && limit > 0 ? limit : null;
  const roster: WeekPerson[] = entry.item.roster?.length ? entry.item.roster : entry.players;
  const counted = Math.max(entry.players.length + 1, roster.length);
  const count = max ? Math.min(counted, max) : counted;
  const open = max ? max - count : 0;
  const avatars = roster.slice(0, MAX_AVATARS).map((person, index) => ({
    key: person.id ?? `${person.name}-${index}`,
    id: person.id,
    name: person.name,
    photoUrl: person.photoUrl,
    initials: initialsOf(person.name),
  }));
  const countText = max ? `${count} of ${max}` : String(count);
  const spots = max ? (open > 0 ? ` · ${open} spot${open === 1 ? "" : "s"} left` : " · Full") : "";
  return {
    avatars,
    more: Math.max(0, count - avatars.length),
    count,
    max,
    open,
    countText,
    restText: ` in${spots}`,
    ariaLabel: `${countText} player${max === 1 || (!max && count === 1) ? "" : "s"} in: ${whoIsIn(roster.map((person) => firstName(person.name)), count)}`,
  };
};

/**
 * The time with its end: a lesson's end time gives "3:00–4:30 PM"; a match's duration (it has
 * no end time) gives "3:00 PM · 1.5 hrs"; neither leaves it as it was. Read on the same clock
 * as the start (the week's), so a lesson's venue time stays the venue's.
 */
export const whenWithEnd = (entry: UpNextEntry): string => {
  if (entry.item.time.kind !== "fixed") return entry.when;
  const raw = (entry.item.raw && typeof entry.item.raw === "object" ? entry.item.raw : {}) as Row;
  const startText = raw.start_date_time ?? raw.startDateTime;
  const endText = raw.end_date_time ?? raw.endDateTime;
  const length = startText && endText ? positiveMinutes((Date.parse(String(endText)) - Date.parse(String(startText))) / 60000) : null;
  const [day] = entry.when.split(" · ");
  if (length) {
    const start = new Date(entry.item.time.startsAt);
    return `${day} · ${clockRangeLabel(start, new Date(start.getTime() + length * 60000))}`;
  }
  const hours = positiveMinutes(raw.duration_hours);
  const duration = positiveMinutes(raw.duration_minutes) ?? positiveMinutes(raw.durationMinutes) ?? (hours ? hours * 60 : null);
  return duration ? `${entry.when} · ${durationHours(duration)}` : entry.when;
};

const thenLine = (entry: UpNextEntry): string => {
  const when = entry.when.replace(" · ", " ");
  const match = matchRow(entry);
  const name = match ? (match.is_league_match === true ? entry.title : venueOf(entry, match) ?? entry.title) : entry.title;
  return `Then ${when} · ${name}`;
};

/** `weather`: the hero's forecast, placed after the venue, or null (no line for it). */
export const upNextCard = (upNext: UpNext, weather: WeatherView | null = null): UpNextCardModel | null => {
  const hero = upNext.hero;
  if (!hero) return null;
  const match = matchRow(hero);
  const league = match?.is_league_match === true;
  const venue = venueOf(hero, match);
  let label: string;
  let before: string[];
  let players: UpNextPlayers | null = null;
  let shareMatchId: string | null = null;
  if (match) {
    label = `Up next · ${league ? "League match" : formatName(match.match_format ?? match.format) ?? "Match"}`;
    players = matchPlayers(match, hero);
    before = [league ? hero.title : null, venue].filter((part): part is string => Boolean(part));
    if (!league && players.open > 0 && match.id != null) shareMatchId = String(match.id);
  } else {
    label = `Up next · ${hero.tag}`;
    before = [hero.title, venue].filter((part): part is string => Boolean(part));
  }
  const next = upNext.rest[0] ?? null;
  return {
    label,
    when: whenWithEnd(hero),
    detail: [...before, weather?.text ?? null].filter(Boolean).join(" · "),
    detailParts: { before: before.join(" · ") || null, weather, after: null },
    href: hero.item.href,
    players,
    playersHref: players && hero.item.href ? hero.item.href : null,
    directionsUrl: hero.directionsUrl,
    shareMatchId,
    shareLabel: hero.item.iHost ? "Invite" : "Share",
    then: next ? { text: thenLine(next), href: next.item.href } : null,
  };
};
