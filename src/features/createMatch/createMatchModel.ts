// The New match sheet (VITE_CREATE_V2): formats, the draft it builds, and "Play again" (copy a
// recent hosted match to the next same weekday). Pure, so it's tested.
import { normalizeVenueLabel } from "../../utils/venueLabel";
import { BALLS_DEFAULT_CUTOFF } from "../matchDetails/matchDetailsModel";
import type { Invitee } from "./inviteModel";

export type FormatKey = "singles" | "doubles" | "dingles" | "round_robin";

export interface FormatOption {
  key: FormatKey;
  label: string;
  /** The tile's badge: "1v1", "2v2", "3+", "RR". */
  badge: string;
  sub: string;
  /** Players, the host included. */
  players: number;
  /** What the API stores in match_format. */
  apiFormat: string;
}

export const FORMATS: FormatOption[] = [
  { key: "singles", label: "Singles", badge: "1v1", sub: "2 players", players: 2, apiFormat: "Singles" },
  { key: "doubles", label: "Doubles", badge: "2v2", sub: "4 players", players: 4, apiFormat: "Doubles" },
  { key: "dingles", label: "Dingles", badge: "3+", sub: "Group rotation", players: 8, apiFormat: "Dingles" },
  { key: "round_robin", label: "Round robin", badge: "RR", sub: "Group, switch partners", players: 8, apiFormat: "Round Robin" },
];

export const formatOption = (key: FormatKey | null | undefined) => FORMATS.find((format) => format.key === key) ?? null;

/** A stored match_format as one of ours ("Round Robin", "round_robin", "dingles"...). */
export const formatKeyOf = (value: unknown): FormatKey | null => {
  const text = String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (text === "singles") return "singles";
  if (text === "doubles" || text === "mixed_doubles") return "doubles";
  if (text === "dingles") return "dingles";
  if (text === "round_robin") return "round_robin";
  return null;
};

export interface TimeChoice {
  /** "YYYY-MM-DD" on the host's calendar. */
  date: string;
  /** "HH:MM", 24-hour. */
  time: string;
}

export interface PlaceChoice {
  location_text: string;
  latitude: number | null;
  longitude: number | null;
}

export type LevelChoice = { mode: "around" } | { mode: "any" } | { mode: "custom"; min: number; max: number };

export interface MatchDraft {
  format: FormatKey | null;
  playerLimit: number;
  /** The first is the match's own; up to 2 more are options players pick from. */
  times: TimeChoice[];
  durationMinutes: number;
  places: PlaceChoice[];
  type: "open" | "private";
  level: LevelChoice;
  balls: boolean;
  notes: string;
  /** Private: who to invite once it's posted. */
  invites: Invitee[];
}

export const blankDraft = (): MatchDraft => ({
  format: null,
  playerLimit: 4,
  times: [],
  durationMinutes: 120,
  places: [],
  type: "open",
  level: { mode: "around" },
  balls: false,
  notes: "",
  invites: [],
});

/** Whether the host has entered anything worth asking about before closing. */
export const draftTouched = (draft: MatchDraft) =>
  Boolean(draft.format || draft.times.length || draft.places.length || draft.notes.trim() || draft.invites.length);

const pad = (value: number) => String(value).padStart(2, "0");
const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** An instant's weekday (0 = Sunday) and "HH:MM" on a time zone's clock (the browser's without one). */
export const zoneClock = (instant: string | number | Date, timeZone?: string | null): { weekday: number; time: string } | null => {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      ...(timeZone ? { timeZone } : {}),
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(read("weekday"));
    return weekday < 0 ? null : { weekday, time: `${read("hour")}:${read("minute")}` };
  } catch {
    return zoneClock(instant, null);
  }
};

/**
 * The next day that's `weekday` at `time`: today if it's that day and the time hasn't passed,
 * else the coming one. "YYYY-MM-DD" on the browser's calendar.
 */
export const nextOccurrence = (weekday: number, time: string, now = new Date()): string => {
  const [hour, minute] = time.split(":").map(Number);
  for (let add = 0; add <= 7; add += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, hour || 0, minute || 0);
    if (day.getDay() === weekday && day.getTime() > now.getTime()) return dateKey(day);
  }
  return dateKey(now);
};

export interface PlayAgainMatch {
  id: number | string;
  match_format: string | null;
  start_date_time: string;
  timezone: string | null;
  duration_minutes: number | null;
  location_text: string | null;
  latitude: number | null;
  longitude: number | null;
  match_type: string | null;
  skill_level_min: number | null;
  skill_level_max: number | null;
  player_limit: number | null;
  balls: string | null;
  notes: string | null;
}

/** A recent hosted match as a draft, on the next same weekday at the same time. */
export const draftFromPlayAgain = (match: PlayAgainMatch, now = new Date()): MatchDraft => {
  const clock = zoneClock(match.start_date_time, match.timezone) ?? { weekday: now.getDay(), time: "18:00" };
  const format = formatKeyOf(match.match_format) ?? "doubles";
  const min = match.skill_level_min;
  const max = match.skill_level_max;
  return {
    format,
    playerLimit: Number(match.player_limit) || formatOption(format)?.players || 4,
    times: [{ date: nextOccurrence(clock.weekday, clock.time, now), time: clock.time }],
    durationMinutes: Number(match.duration_minutes) || 120,
    places: match.location_text
      ? [{ location_text: match.location_text, latitude: match.latitude ?? null, longitude: match.longitude ?? null }]
      : [],
    type: match.match_type === "private" ? "private" : "open",
    level: min === null || min === undefined ? { mode: "any" } : { mode: "custom", min: Number(min), max: Number(max ?? min) },
    // Before the fix (W0) every match said "Host provides" without asking: only copy a later one.
    balls:
      String(match.balls ?? "").trim().toLowerCase() === "host provides" &&
      Date.parse(match.start_date_time) >= Date.parse(BALLS_DEFAULT_CUTOFF),
    notes: match.notes ?? "",
    invites: [],
  };
};

/** "3 PM", "3:30 PM". */
export const shortClock = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  const period = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 || 12;
  return minute ? `${twelve}:${pad(minute)} ${period}` : `${twelve} ${period}`;
};

/** "1.5h", "2h", "45m". */
export const shortLength = (minutes: number) =>
  minutes < 60 ? `${minutes}m` : `${Number.isInteger(minutes / 60) ? minutes / 60 : Math.round((minutes / 60) * 10) / 10}h`;

/** The Play again card: "Dingles · Sat 3 PM" and "Penmar · 2h · open · 4.5". */
export const playAgainLabels = (match: PlayAgainMatch): { title: string; detail: string } => {
  const format = formatOption(formatKeyOf(match.match_format))?.label ?? (match.match_format || "Match");
  const clock = zoneClock(match.start_date_time, match.timezone);
  const day = clock ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][clock.weekday] : null;
  const venue = match.location_text ? (normalizeVenueLabel(match.location_text) || match.location_text).split(/\s+(?:recreation|rec)\b/i)[0] : null;
  const min = match.skill_level_min;
  const max = match.skill_level_max;
  const level = min === null || min === undefined ? null : Number(max ?? min) === Number(min) ? levelText(Number(min)) : `${levelText(Number(min))}–${levelText(Number(max))}`;
  return {
    title: [format, clock && day ? `${day} ${shortClock(clock.time)}` : null].filter(Boolean).join(" · "),
    detail: [
      venue,
      match.duration_minutes ? shortLength(Number(match.duration_minutes)) : null,
      match.match_type === "private" ? "private" : "open",
      level,
    ]
      .filter(Boolean)
      .join(" · "),
  };
};

/** The steps, in order, for this draft (Private adds "invite" before Review). */
export type StepKey = "what" | "when" | "where" | "who" | "invite" | "review";
export const stepsFor = (draft: MatchDraft): StepKey[] =>
  draft.type === "private" ? ["what", "when", "where", "who", "invite", "review"] : ["what", "when", "where", "who", "review"];

/** Dingles and round robins take 3 to 16 players (the host included); singles and doubles are fixed. */
export const PLAYER_RANGE = { min: 3, max: 16 } as const;
export const hasPlayerChoice = (format: FormatKey | null) => format === "dingles" || format === "round_robin";

/**
 * The starting player count for a format: fixed for singles (2) and doubles (4); for dingles and
 * round robins, the host's last match of that format (the create context's player_limits),
 * kept to 3–16, else 8.
 */
export const defaultPlayers = (format: FormatKey, lastLimits: Record<string, number> = {}): number => {
  const option = formatOption(format);
  if (!hasPlayerChoice(format)) return option?.players ?? 4;
  const last = Number(lastLimits[format]);
  return Number.isInteger(last) && last > 0 ? Math.min(PLAYER_RANGE.max, Math.max(PLAYER_RANGE.min, last)) : option?.players ?? 8;
};

/** "8 players (you + 7)". */
export const playersLabel = (count: number) => `${count} players (you + ${count - 1})`;

// ---- When ----

export const MAX_TIME_OPTIONS = 3;
export const DURATIONS = [60, 90, 120, 180] as const;
export const FIRST_SLOT = "06:00";
export const LAST_SLOT = "22:00";

export const toDateKey = dateKey;

export const parseDateKey = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};

/** Today and the next 6 days: { date, label ("Today", "Wed"), day (5) }. */
export const dayStrip = (now = new Date()) =>
  Array.from({ length: 7 }, (_, add) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add);
    return {
      date: dateKey(day),
      label: add === 0 ? "Today" : day.toLocaleDateString("en-US", { weekday: "short" }),
      day: day.getDate(),
    };
  });

/** 6:00 AM to 10:00 PM in 30-minute steps, as "HH:MM". */
export const timeSlots = (): string[] => {
  const slots: string[] = [];
  for (let minutes = 6 * 60; minutes <= 22 * 60; minutes += 30) slots.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
  return slots;
};

const minutesOf = (time: string) => {
  const [hour, minute] = time.split(":").map(Number);
  return (hour || 0) * 60 + (minute || 0);
};

/** Whether a date and time is still ahead of now (the browser's clock). */
export const isAhead = (choice: TimeChoice, now = new Date()) => {
  const day = parseDateKey(choice.date);
  day.setMinutes(minutesOf(choice.time));
  return day.getTime() > now.getTime();
};

/**
 * Where the first time starts: the host's usual start time when it's still ahead today (else
 * tomorrow at it), otherwise the next whole hour today (tomorrow at 6 PM once it's past 10 PM).
 */
export const defaultTime = (usualStart: string | null, now = new Date()): TimeChoice => {
  const today = dateKey(now);
  const tomorrow = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const slots = timeSlots();
  if (usualStart && slots.includes(usualStart)) {
    return isAhead({ date: today, time: usualStart }, now) ? { date: today, time: usualStart } : { date: tomorrow, time: usualStart };
  }
  const nextHour = now.getHours() + 1;
  if (nextHour < 6) return { date: today, time: FIRST_SLOT };
  if (nextHour > 22) return { date: tomorrow, time: "18:00" };
  return { date: today, time: `${pad(nextHour)}:00` };
};

/** "Sat 5 · 3:00 PM", for an option's chip. */
export const timeChipLabel = (choice: TimeChoice) => {
  const day = parseDateKey(choice.date);
  return `${day.toLocaleDateString("en-US", { weekday: "short" })} ${day.getDate()} · ${shortClock(choice.time).replace(/^(\d+) /, "$1:00 ")}`;
};

/** "3:00–5:00 PM", or "11:00 AM–1:00 PM". */
export const timeRange = (time: string, minutes: number) => {
  const end = minutesOf(time) + minutes;
  const endTime = `${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`;
  const full = (value: string) => shortClock(value).replace(/^(\d+) /, "$1:00 ");
  const [startClock, startPeriod] = full(time).split(" ");
  const [endClock, endPeriod] = full(endTime).split(" ");
  return startPeriod === endPeriod ? `${startClock}–${endClock} ${endPeriod}` : `${startClock} ${startPeriod}–${endClock} ${endPeriod}`;
};

/** "Sat, Dec 5 · 3:00–5:00 PM". */
export const whenLine = (choice: TimeChoice, minutes: number) => {
  const day = parseDateKey(choice.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return `${day} · ${timeRange(choice.time, minutes)}`;
};

/** The same day and time twice can't be two options. */
export const hasDuplicateTimes = (times: TimeChoice[]) =>
  new Set(times.map((choice) => `${choice.date} ${choice.time}`)).size !== times.length;

/** "1h", "1.5h", "2h", "3h". */
export const durationLabel = (minutes: number) => shortLength(minutes);

// ---- Where ----

export const MAX_PLACE_OPTIONS = 3;

/** A court's name from its stored text: "Penmar Recreation Center, 1341 Lake St, …" -> "Penmar Recreation Center". */
export const courtTitle = (locationText: string) => locationText.split(",")[0].trim() || locationText.trim();

/** "0.4 mi", "12 mi". */
export const milesLabel = (miles: number | null | undefined) =>
  miles === null || miles === undefined || !Number.isFinite(Number(miles)) ? null : `${Number(miles) < 10 ? Number(miles).toFixed(1) : Math.round(Number(miles))} mi`;

/** "Played here 12 times · 0.4 mi". */
export const yourCourtDetail = (court: { matches_played: number; distance_miles: number | null }) =>
  [court.matches_played === 1 ? "Played here once" : `Played here ${court.matches_played} times`, milesLabel(court.distance_miles)]
    .filter(Boolean)
    .join(" · ");

/** "West LA · 2.1 mi". */
export const nearbyDetail = (court: { area: string | null; distance_miles: number }) =>
  [court.area, milesLabel(court.distance_miles)].filter(Boolean).join(" · ");

/** Whether two places are the same court: same name, or within about 100 m. */
export const samePlace = (a: PlaceChoice, b: PlaceChoice) => {
  if (courtTitle(a.location_text).toLowerCase() === courtTitle(b.location_text).toLowerCase()) return true;
  if (a.latitude === null || a.longitude === null || b.latitude === null || b.longitude === null) return false;
  return Math.abs(a.latitude - b.latitude) < 0.001 && Math.abs(a.longitude - b.longitude) < 0.0012;
};

/** Adds a place, or takes it out if it's already there; never more than 3. */
export const togglePlace = (places: PlaceChoice[], place: PlaceChoice): PlaceChoice[] => {
  if (places.some((existing) => samePlace(existing, place))) return places.filter((existing) => !samePlace(existing, place));
  return places.length >= MAX_PLACE_OPTIONS ? places : [...places, place];
};

// ---- Who ----

/** "Around 4.5": 0.5 below to 0.25 above, kept to 1.0–7.0. */
export const aroundRange = (level: number) => ({
  min: Math.max(1, Math.round((level - 0.5) * 100) / 100),
  max: Math.min(7, Math.round((level + 0.25) * 100) / 100),
});

/** The host's level on the half-point scale ("Around 4.5"), from their rating. */
export const roundedLevel = (level: number | null | undefined) =>
  level === null || level === undefined || !Number.isFinite(Number(level)) || Number(level) <= 0 ? null : Math.round(Number(level) * 2) / 2;

/** "4.5", "4.0", "4.75". */
export const levelText = (value: number) => (Number.isInteger(value * 2) ? value.toFixed(1) : String(Math.round(value * 100) / 100));

/** The levels a custom range picks from: 1.5 to 7.0 in quarters. */
export const LEVEL_STEPS: number[] = Array.from({ length: 23 }, (_, index) => 1.5 + index * 0.25);

/** The range a level choice saves (null for any level). */
export const levelRangeOf = (level: LevelChoice, hostLevel: number | null) => {
  if (level.mode === "custom") return { min: Math.min(level.min, level.max), max: Math.max(level.min, level.max) };
  if (level.mode === "around" && hostLevel !== null) return aroundRange(hostLevel);
  return null;
};

/** "around 4.5", "any level", "4.0–4.75". */
export const levelLabel = (level: LevelChoice, hostLevel: number | null) => {
  if (level.mode === "around" && hostLevel !== null) return `around ${levelText(hostLevel)}`;
  const range = levelRangeOf(level, hostLevel);
  if (!range) return "any level";
  return range.min === range.max ? levelText(range.min) : `${levelText(range.min)}–${levelText(range.max)}`;
};

/** The helper under the level choice. */
export const levelHelp = (level: LevelChoice, hostLevel: number | null) => {
  if (level.mode === "around" && hostLevel !== null) {
    const range = aroundRange(hostLevel);
    return `Around ${levelText(hostLevel)} means players rated ${levelText(range.min)} to ${levelText(range.max)}.`;
  }
  if (level.mode === "custom") return "Only players rated in this range can join.";
  return "Anyone can join, whatever their level.";
};

// ---- Review ----

const dayShort = (date: string) => parseDateKey(date).toLocaleDateString("en-US", { weekday: "short" });

/** "Dingles · 8 players" (the count only where the host chose it). */
export const whatLabel = (draft: MatchDraft) => {
  const format = formatOption(draft.format);
  if (!format) return "—";
  return hasPlayerChoice(draft.format) ? `${format.label} · ${draft.playerLimit} players` : format.label;
};

/** "Sat, Dec 5 · 3:00–5:00 PM", or "Sat 3 PM or Sun 10 AM · 2h" with options. */
export const whenReviewLabel = (draft: MatchDraft) => {
  if (!draft.times.length) return "—";
  if (draft.times.length === 1) return whenLine(draft.times[0], draft.durationMinutes);
  return `${draft.times.map((choice) => `${dayShort(choice.date)} ${shortClock(choice.time)}`).join(" or ")} · ${shortLength(draft.durationMinutes)}`;
};

/** "Penmar Recreation Center", or "Penmar or Mar Vista" with options. */
export const whereReviewLabel = (draft: MatchDraft) => {
  if (!draft.places.length) return "—";
  if (draft.places.length === 1) return courtTitle(draft.places[0].location_text);
  return draft.places.map((place) => courtTitle(place.location_text).replace(/\s+(Recreation Center|Rec Center|Park|Tennis Center|Tennis Courts)$/i, "")).join(" or ");
};

/** "Open · around 4.5", "Private · invite after posting". */
export const whoLabel = (draft: MatchDraft, hostLevel: number | null) => {
  if (draft.type === "open") return `Open · ${levelLabel(draft.level, hostLevel)}`;
  return draft.invites.length ? `Private · ${draft.playerLimit} spots` : "Private · invite after posting";
};

// ---- Post ----

/** A day and time on the host's clock as an instant. */
export const choiceInstant = (choice: TimeChoice) => {
  const day = parseDateKey(choice.date);
  const [hour, minute] = choice.time.split(":").map(Number);
  day.setHours(hour || 0, minute || 0, 0, 0);
  return day;
};

const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

/**
 * What POST /matches takes for a draft: the first time and place are the match's own, the rest
 * go in time_options / location_options for players to pick from. Levels only for open matches
 * ("any level" sends none); balls only when the host said they'd bring them.
 */
export const buildCreatePayload = (draft: MatchDraft, hostLevel: number | null, timeZone = browserZone()) => {
  const format = formatOption(draft.format);
  const [first, ...moreTimes] = draft.times;
  const [place, ...morePlaces] = draft.places;
  if (!format || !first || !place) throw new Error("The match needs a format, a time and a place.");
  const start = choiceInstant(first);
  const range = draft.type === "open" ? levelRangeOf(draft.level, hostLevel) : null;
  const notes = draft.notes.trim();
  return {
    status: "upcoming",
    match_type: draft.type,
    start_date_time: start.toISOString(),
    ...(timeZone ? { timezone: timeZone } : {}),
    utc_offset_minutes: -start.getTimezoneOffset(),
    duration_minutes: draft.durationMinutes,
    location_text: place.location_text,
    latitude: place.latitude ?? undefined,
    longitude: place.longitude ?? undefined,
    player_limit: draft.playerLimit,
    match_format: format.apiFormat,
    notes: notes || undefined,
    ...(range ? { skill_level_min: range.min, skill_level_max: range.max } : {}),
    balls: draft.balls ? "Host provides" : undefined,
    ...(moreTimes.length ? { time_options: moreTimes.map((choice) => choiceInstant(choice).toISOString()) } : {}),
    ...(morePlaces.length ? { location_options: morePlaces } : {}),
    is_hidden: false,
    listing_visibility: "listed",
  };
};

// ---- Posted ----

export interface PostedPointsCard {
  /** "Earn 25 points for hosting". */
  title: string;
  /** "About $1.25 off at The Tennis Garage. Each player gets 5." */
  value: string;
  /** "Counts once it's played with at least 3 other players". */
  needs: string;
  /** "This month: 2 of 8 hosted matches have earned points", or the cap message. */
  month: string;
  used: number;
  cap: number;
  capped: boolean;
}

/** The confirmation's points card, from the create context's points (null when they're off). */
export const postedPointsCard = (
  points: {
    enabled: boolean;
    vendor?: { name: string };
    host_points?: number;
    player_points?: number;
    monthly_cap?: number;
    point_value_cents?: number;
    organised_this_month?: number;
  } | null | undefined,
  format: FormatKey | null,
): PostedPointsCard | null => {
  if (!points?.enabled) return null;
  const host = Number(points.host_points) || 25;
  const player = Number(points.player_points) || 5;
  const cap = Number(points.monthly_cap) || 8;
  const used = Math.min(cap, Number(points.organised_this_month) || 0);
  const cents = host * (Number(points.point_value_cents) || 5);
  const shop = points.vendor?.name || "the shop";
  const others = format === "singles" ? "at least 1 other player" : "at least 3 other players";
  const capped = used >= cap;
  return {
    title: `Earn ${host} points for hosting`,
    value: `About ${"$"}${(cents / 100).toFixed(2)} off at ${shop}. Each player gets ${player}.`,
    needs: `Counts once it's played with ${others}`,
    month: capped
      ? `You've earned hosting points for ${cap} matches this month, the most there is. Matches played next month earn them again.`
      : `This month: ${used} of ${cap} hosted matches have earned points`,
    used,
    cap,
    capped,
  };
};

/** "Dingles · Sat, Dec 5 · 3:00–5:00 PM" and "Penmar Recreation Center · open · around 4.5". */
export const postedSummary = (draft: MatchDraft, hostLevel: number | null): [string, string] => [
  `${formatOption(draft.format)?.label ?? "Match"} · ${whenReviewLabel(draft)}`,
  `${whereReviewLabel(draft)} · ${draft.type === "private" ? "private" : `open · ${levelLabel(draft.level, hostLevel)}`}`,
];

// ---- Several matches, and repeat weekly ----

export const REPEAT_WEEKS = 4;

/** The same match `weeks` weeks later: every time option moves; nothing else changes. */
export const shiftWeeks = (draft: MatchDraft, weeks: number): MatchDraft => ({
  ...draft,
  times: draft.times.map((choice) => {
    const day = parseDateKey(choice.date);
    day.setDate(day.getDate() + weeks * 7);
    return { ...choice, date: dateKey(day) };
  }),
});

/** A copy for "+ Add another match": same everything but its own invite list. */
export const copyForAnother = (draft: MatchDraft): MatchDraft => ({ ...draft, invites: [...draft.invites] });

/** Whether players pick from options on this match. */
export const hasOptions = (draft: MatchDraft) => draft.times.length > 1 || draft.places.length > 1;

/** How many matches posting makes: each draft, times 4 when repeating weekly. */
export const postCount = (drafts: MatchDraft[], repeat: boolean) => drafts.length * (repeat ? REPEAT_WEEKS : 1);

/** "Post match", "Post 2 matches", "Post and send 9 invites" (one private match, no repeat). */
export const postButtonLabel = (drafts: MatchDraft[], repeat: boolean) => {
  const count = postCount(drafts, repeat);
  if (count > 1) return `Post ${count} matches`;
  const only = drafts[0];
  const invites = only?.type === "private" ? only.invites.length : 0;
  return invites ? `Post and send ${invites} invite${invites === 1 ? "" : "s"}` : "Post match";
};

/** A card's who line: "Open · around 4.5", "Private · 9 invited", "Private · invite after posting". */
export const cardWhoLabel = (draft: MatchDraft, hostLevel: number | null) =>
  draft.type === "private"
    ? draft.invites.length
      ? `Private · ${draft.invites.length} invited`
      : "Private · invite after posting"
    : `Open · ${levelLabel(draft.level, hostLevel)}`;

/** Several .ics events in one calendar file (one download adds them all). */
export const combineIcs = (files: string[]) => {
  const events = files.flatMap((file) => {
    const start = file.indexOf("BEGIN:VEVENT");
    const end = file.lastIndexOf("END:VEVENT");
    return start >= 0 && end > start ? [file.slice(start, end + "END:VEVENT".length)] : [];
  });
  if (!files.length) return "";
  const head = files[0].slice(0, files[0].indexOf("BEGIN:VEVENT"));
  return `${head}${events.join("\r\n")}\r\nEND:VCALENDAR`;
};

/**
 * Challenge, Propose a match, Play with this player (/matches/create): the player to invite,
 * and the court they named, if any.
 */
export interface MatchPrefill {
  invitee: { id: number; name: string; avatarUrl: string | null };
  court: string | null;
}

/** The route state those pages send ({ connectIntent }) as a prefill; null without a player id. */
export const prefillFromRouteState = (state: unknown): MatchPrefill | null => {
  const intent = (state as { connectIntent?: unknown } | null)?.connectIntent as
    | { invitee?: { id?: unknown; name?: unknown; avatarUrl?: unknown }; preferredCourt?: unknown }
    | undefined;
  const id = Number(intent?.invitee?.id);
  if (!intent?.invitee || !Number.isInteger(id) || id <= 0) return null;
  const name = typeof intent.invitee.name === "string" && intent.invitee.name.trim() ? intent.invitee.name.trim() : "Player";
  const avatarUrl = typeof intent.invitee.avatarUrl === "string" && intent.invitee.avatarUrl ? intent.invitee.avatarUrl : null;
  const court = typeof intent.preferredCourt === "string" && intent.preferredCourt.trim() ? intent.preferredCourt.trim() : null;
  return { invitee: { id, name, avatarUrl }, court };
};

/** Private singles with that player invited, at their court if they named one; starts on When. */
export const draftForOpponent = (prefill: MatchPrefill, usualStart: string | null = null, now = new Date()): MatchDraft => ({
  ...blankDraft(),
  format: "singles",
  playerLimit: 2,
  times: [defaultTime(usualStart, now)],
  places: prefill.court ? [{ location_text: prefill.court, latitude: null, longitude: null }] : [],
  type: "private",
  invites: [{ kind: "player", id: prefill.invitee.id, name: prefill.invitee.name, avatarUrl: prefill.invitee.avatarUrl, ntrp: null }],
});

/** A court known only by name takes its coordinates from the same court in Your courts or Nearby. */
export const locatePlace = (
  place: PlaceChoice,
  courts: { your_courts: { location_text: string; latitude: number | null; longitude: number | null }[]; nearby: { name: string; latitude: number; longitude: number }[] },
): PlaceChoice => {
  if (place.latitude !== null && place.longitude !== null) return place;
  const known = [
    ...courts.your_courts.map((court) => ({ location_text: court.location_text, latitude: court.latitude, longitude: court.longitude })),
    ...courts.nearby.map((court) => ({ location_text: court.name, latitude: court.latitude, longitude: court.longitude })),
  ].find((court) => court.latitude !== null && court.longitude !== null && samePlace(court, place));
  return known ?? place;
};
