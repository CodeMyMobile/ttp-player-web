// Home v3's "Your circle": what people the player knows are up to. Open matches
// from GET /matches/circle (people they've added or played, in a match that still has room):
// "Federico is looking to hit" (singles or no format), "Samuel is hosting Dingles"; then recent
// wins (GET /player/circle/results): "Artur beat Ben 6–4, 7–5 · now NTRP 4.25". A coach's classes
// from that endpoint belong to "Lessons and coaches", not here. Pure, so it's tested.
import type { CircleWin } from "../../api/circle";
import type { CircleMatch, CirclePerson, CircleResponse } from "../../utils/homeCircle";
import { initialsOf } from "../../utils/homeCircle";
import { normalizeVenueLabel } from "../../utils/venueLabel";

export interface CircleActivityRow {
  key: string;
  title: string;
  detail: string | null;
  avatarUrl: string | null;
  initials: string;
  href: string;
  /** "Join" while there's room and they aren't in it; null once they're in. */
  cta: string | null;
}

const MAX_ROWS = 3;
const clean = (value: unknown): string => String(value ?? "").trim();
const firstName = (name: unknown): string => clean(name).split(/\s+/)[0] ?? "";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "Sat, Dec 5 · 3:00 PM" (the API's wall-clock label) as "Sat 3 PM", "Today 2 PM",
 * "Tomorrow 9:30 AM". Anything else is shown as it came.
 */
export const shortWhen = (label: unknown, now: Date = new Date()): string | null => {
  const text = clean(label);
  if (!text) return null;
  const match = text.match(/^(\w{3}), (\w{3}) (\d{1,2}) · (\d{1,2}):(\d{2}) ([AP]M)$/);
  if (!match) return text;
  const [, day, month, date, hour, minutes, half] = match;
  const time = `${hour}${minutes === "00" ? "" : `:${minutes}`} ${half}`;
  const sameDay = (when: Date) => MONTHS[when.getMonth()] === month && when.getDate() === Number(date);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const dayLabel = sameDay(now) ? "Today" : sameDay(tomorrow) ? "Tomorrow" : day;
  return `${dayLabel} ${time}`;
};

const formatName = (value: unknown): string | null => {
  const text = clean(value).replace(/_/g, " ");
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : null;
};

const LOOKING_TO_HIT = new Set(["", "singles", "hit", "hitting", "rally"]);

const matchActivity = (match: CircleMatch, bookedKeys: Set<string>, now: Date): CircleActivityRow | null => {
  const people: CirclePerson[] = Array.isArray(match.people) ? match.people : [];
  const lead = people.find((person) => person.is_host) ?? people[0];
  if (!lead) return null;
  const name = firstName(lead.full_name) || "Someone you know";
  const format = clean(match.format).toLowerCase();
  const youreIn = bookedKeys.has(`match:${match.match_id}`);
  const spots = Number(match.spots_open);
  let title: string;
  if (lead.is_host) {
    title = LOOKING_TO_HIT.has(format) ? `${name} is looking to hit` : `${name} is hosting ${formatName(match.format)}`;
  } else {
    title = `${name} is playing${format ? ` ${clean(match.format).replace(/_/g, " ")}` : ""}`;
  }
  const detail = [
    shortWhen(match.when_label, now),
    match.location ? normalizeVenueLabel(match.location) || clean(match.location) : null,
    lead.is_host && LOOKING_TO_HIT.has(format) && format ? format : null,
    !lead.is_host && clean(match.host?.full_name) ? `hosted by ${firstName(match.host?.full_name)}` : null,
    youreIn ? "you're in" : null,
  ].filter(Boolean);
  return {
    key: `match-${match.match_id}`,
    title,
    detail: detail.length ? detail.join(" · ") : null,
    avatarUrl: lead.profile_picture || null,
    initials: initialsOf(lead.full_name),
    href: `/matches/${match.match_id}`,
    cta: youreIn || !(Number.isFinite(spots) && spots > 0) ? null : "Join",
  };
};

/** Up to three rows, soonest first as the API sends them. */
export const circleActivityRows = (
  response: CircleResponse | null | undefined,
  { bookedKeys = new Set<string>(), now = new Date() }: { bookedKeys?: Set<string>; now?: Date } = {},
): CircleActivityRow[] =>
  (Array.isArray(response?.matches) ? response!.matches : [])
    .map((match) => matchActivity(match, bookedKeys, now))
    .filter((row): row is CircleActivityRow => row !== null)
    .slice(0, MAX_ROWS);

/** "76 players to hit with near you", or null without a count. */
export const playersNearLine = (total: number | null | undefined): string | null => {
  const count = Number(total);
  if (!Number.isFinite(count) || count <= 0) return null;
  return `${count} player${count === 1 ? "" : "s"} to hit with near you`;
};

/** "Today", "Yesterday", or the weekday ("Sat") for a YYYY-MM-DD date. */
const dayLabel = (date: string, now: Date): string => {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return "";
  const played = new Date(year, month - 1, day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today.getTime() - played.getTime()) / (24 * 60 * 60 * 1000));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return played.toLocaleDateString("en-US", { weekday: "short" });
};

/** "4.25" or "4.5": a level as levels are written (halves to one place, quarters to two). */
const ntrpText = (value: number) => (Number.isInteger(value * 2) ? value.toFixed(1) : value.toFixed(2));

/**
 * "Artur beat Ben 6–4, 7–5", "Yesterday · now NTRP 4.25", to the winner's profile. The rating
 * is shown on the NTRP scale levels use (the API's conversion of the Tennis Plan Rating), never
 * as a raw TPR, which is on a different scale (a 6.5 TPR isn't a 6.5 level).
 */
export const circleWinRows = (wins: CircleWin[], now: Date = new Date()): CircleActivityRow[] =>
  wins.map((win) => {
    const score = win.score ? win.score.replace(/(\d)\s*-\s*(\d)/g, "$1–$2") : null;
    const ntrp = Number(win.ntrp_after);
    const hasNtrp = win.ntrp_after !== null && win.ntrp_after !== undefined && Number.isFinite(ntrp) && ntrp > 0;
    const loser = firstName(win.loser.full_name);
    return {
      key: `result-${win.result_id}`,
      title: `${firstName(win.winner.full_name) || "Someone you know"} beat ${loser || "their opponent"}${score ? ` ${score}` : ""}${win.retired ? " (retired)" : ""}`,
      detail: [dayLabel(win.played_at, now), hasNtrp ? `now NTRP ${ntrpText(ntrp)}` : null]
        .filter(Boolean)
        .join(" · ") || null,
      avatarUrl: win.winner.picture || null,
      initials: initialsOf(win.winner.full_name),
      href: `/players/${win.winner.id}`,
      cta: null,
    };
  });

/** Open matches first (something to do), then results, three rows in all: two matches at most
 *  when there's a result to show, so it isn't always crowded out. */
export const circleRows = (matches: CircleActivityRow[], wins: CircleActivityRow[]): CircleActivityRow[] =>
  [...matches.slice(0, wins.length ? MAX_ROWS - 1 : MAX_ROWS), ...wins].slice(0, MAX_ROWS);
