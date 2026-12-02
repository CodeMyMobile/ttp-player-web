// The New match sheet (VITE_CREATE_V2): formats, the draft it builds, and "Play again" (copy a
// recent hosted match to the next same weekday). Pure, so it's tested.
import { normalizeVenueLabel } from "../../utils/venueLabel";
import { BALLS_DEFAULT_CUTOFF } from "../matchDetails/matchDetailsModel";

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
  { key: "dingles", label: "Dingles", badge: "3+", sub: "Group rotation", players: 4, apiFormat: "Dingles" },
  { key: "round_robin", label: "Round robin", badge: "RR", sub: "Group, switch partners", players: 6, apiFormat: "Round Robin" },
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
});

/** Whether the host has entered anything worth asking about before closing. */
export const draftTouched = (draft: MatchDraft) =>
  Boolean(draft.format || draft.times.length || draft.places.length || draft.notes.trim());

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

const levelText = (value: number) => (Number.isInteger(value * 2) ? value.toFixed(1) : String(value));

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
