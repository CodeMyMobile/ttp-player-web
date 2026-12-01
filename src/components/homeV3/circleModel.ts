// Home v3's "Your circle": what people the player knows are up to. For now, open matches
// from GET /matches/circle (people they've added or played, in a match that still has room):
// "Federico is looking to hit" (singles or no format), "Samuel is hosting Dingles". Logged
// results ("Artur won 6–4, 7–5 · now TRP 4.1") come with the backend step. A coach's classes
// from that endpoint belong to "Lessons and coaches", not here. Pure, so it's tested.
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
