// The match details page's words: the date line with its range and length, the NTRP level,
// the weather row, and the calendar event (.ics file and Google Calendar link). Pure, so it's
// tested.
import type { Forecast } from "../../api/weather";
import { weatherView, type WeatherIcon } from "../../components/homeV3/weatherModel";
import { clockLabel, clockRangeLabel, durationShort, positiveMinutes } from "../../utils/timeRange";
import { normalizeVenueLabel } from "../../utils/venueLabel";

type Row = Record<string, unknown>;

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

const dateOf = (value: unknown): Date | null => {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
};

/** The venue's IANA time zone, when the match has a usable one. */
export const matchTimeZone = (match: Row): string | null => {
  const zone = text(match.timezone) ?? text(match.time_zone);
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
};

export const matchStart = (match: Row): Date | null => dateOf(match.start_date_time ?? match.startDateTime);

/** How long it runs, when the match says (an end time, else its duration); never a default. */
export const matchDurationMinutes = (match: Row): number | null => {
  const start = matchStart(match);
  const end = dateOf(match.end_date_time ?? match.endDateTime);
  if (start && end) {
    const minutes = (end.getTime() - start.getTime()) / 60000;
    if (minutes > 0 && minutes < 24 * 60) return minutes;
  }
  const hours = positiveMinutes(match.duration_hours);
  return positiveMinutes(match.duration_minutes) ?? positiveMinutes(match.durationMinutes) ?? (hours ? hours * 60 : null);
};

/**
 * The time line in two parts: "Sat, Dec 5 · 3:00–5:00 PM" and its length "2h" (drawn grey),
 * or "Sat, Dec 5 · 3:00 PM" and null when its length isn't known.
 */
export const matchWhenParts = (match: Row): { when: string; length: string | null } | null => {
  const start = matchStart(match);
  if (!start) return null;
  const zone = matchTimeZone(match);
  const day = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", ...(zone ? { timeZone: zone } : {}) }).format(start);
  const minutes = matchDurationMinutes(match);
  if (!minutes) return { when: `${day} · ${clockLabel(start, zone)}`, length: null };
  const end = new Date(start.getTime() + minutes * 60000);
  return { when: `${day} · ${clockRangeLabel(start, end, zone)}`, length: durationShort(minutes) };
};

/** "Sat, Dec 5 · 3:00–5:00 PM · 2h"; "Sat, Dec 5 · 3:00 PM" when its length isn't known. */
export const matchWhenLine = (match: Row): string | null => {
  const parts = matchWhenParts(match);
  if (!parts) return null;
  return parts.length ? `${parts.when} · ${parts.length}` : parts.when;
};

/** The page title: the format alone, "Dingles", "Mixed doubles"; "Match" without one. */
export const matchFormatTitle = (match: Row): string => {
  const format = text(match.match_format) ?? text(match.format);
  if (!format) return "Match";
  const words = format.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The venue's name from its address: "Penmar Recreation Center". */
export const matchVenueName = (match: Row): string | null => {
  const address = text(match.location_text) ?? text(match.location);
  return address ? normalizeVenueLabel(address) || address : null;
};

/** Who brings balls, as a chip: "Host brings balls", "Bring your own balls", "Players take turns with balls". */
export const ballsLabel = (value: unknown): string | null => {
  const raw = text(value);
  if (!raw) return null;
  const key = raw.toLowerCase();
  if (key === "host provides" || key === "host" || key === "host_provides") return "Host brings balls";
  if (key === "byo" || key === "bring your own") return "Bring your own balls";
  if (key === "rotate" || key === "rotating") return "Players take turns with balls";
  return `Balls: ${raw}`;
};

/** Wind up to 3 mph reads "calm"; above it, "wind 12 mph". */
export const windWords = (mph: number) => (Math.round(mph) <= 3 ? "calm" : `wind ${Math.round(mph)} mph`);

const level = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= 7 ? number : null;
};

const ntrp = (value: number) => value.toFixed(1);

/** "NTRP 4.5" (one level, or min = max), "NTRP 4.0–4.5", "NTRP 4.0+", "NTRP up to 4.5", or null (all levels). */
export const ntrpLabel = (match: Row): string | null => {
  const single = level(match.skill_level ?? match.skillLevel);
  const min = level(match.skill_level_min ?? match.skillLevelMin);
  const max = level(match.skill_level_max ?? match.skillLevelMax);
  if (min !== null && max !== null) return min === max ? `NTRP ${ntrp(min)}` : `NTRP ${ntrp(Math.min(min, max))}–${ntrp(Math.max(min, max))}`;
  if (single !== null) return `NTRP ${ntrp(single)}`;
  if (min !== null) return `NTRP ${ntrp(min)}+`;
  if (max !== null) return `NTRP up to ${ntrp(max)}`;
  return null;
};

const coord = (value: unknown, limit: number): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit && number !== 0 ? number : null;
};

const pad = (value: number) => String(value).padStart(2, "0");

/** The match's start on its venue's clock ("2026-12-05T15:00"), for the forecast. */
const venueClock = (start: Date, zone: string | null): string => {
  if (zone) {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(start);
    const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return `${read("year")}-${read("month")}-${read("day")}T${read("hour")}:${read("minute")}`;
  }
  return `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}T${pad(start.getHours())}:${pad(start.getMinutes())}`;
};

/** Forecasts reach about a week out (the National Weather Service's hourly forecast). */
export const FORECAST_DAYS = 7;
const DAY_MS = 86_400_000;

export type MatchWeatherPlan =
  | { kind: "none" }
  | { kind: "later"; text: string }
  | { kind: "ask"; lat: number; lng: number; at: string };

/**
 * What the weather row does: nothing (no venue coordinates, or it's over), "Forecast available
 * from Sat, Nov 28" (more than a week out), or ask for the forecast.
 */
export const matchWeatherPlan = (match: Row, now = Date.now()): MatchWeatherPlan => {
  const lat = coord(match.latitude, 90);
  const lng = coord(match.longitude, 180);
  const start = matchStart(match);
  if (lat === null || lng === null || !start || start.getTime() < now) return { kind: "none" };
  const zone = matchTimeZone(match);
  if (start.getTime() - now > FORECAST_DAYS * DAY_MS) {
    const from = new Date(start.getTime() - FORECAST_DAYS * DAY_MS);
    const day = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", ...(zone ? { timeZone: zone } : {}) }).format(from);
    return { kind: "later", text: `Forecast available from ${day}` };
  }
  return { kind: "ask", lat, lng, at: venueClock(start, zone) };
};

export interface MatchWeatherLine {
  icon: WeatherIcon | null;
  /** "66° sunny · calm", "61° partly cloudy · wind 20 mph". */
  text: string;
  warm: boolean;
}

/** The forecast as the home card draws it (icon, warm colour), with the wind always said. */
export const matchWeatherLine = (forecast: Forecast | null | undefined): MatchWeatherLine | null => {
  const view = weatherView(forecast);
  if (!view) return null;
  const words = view.text.replace(/\s*·\s*windy$/, "");
  const wind = Number(forecast?.wind_mph);
  const windText = forecast?.wind_mph !== null && forecast?.wind_mph !== undefined && Number.isFinite(wind) ? windWords(wind) : null;
  return { icon: view.icon, text: [words, windText].filter(Boolean).join(" · "), warm: view.warm };
};

const formatName = (value: unknown): string | null => {
  const name = text(value)?.replace(/_/g, " ");
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : null;
};

/** A calendar needs an end: the match's own length, else two hours. */
export const CALENDAR_FALLBACK_MINUTES = 120;

export interface MatchCalendarEvent {
  title: string;
  start: Date;
  end: Date;
  location: string;
  description: string;
  timeZone: string | null;
  uid: string;
}

/** "Dingles at Penmar Rec Center", from the venue's address; the address is the location. */
export const matchCalendarEvent = (match: Row, link: string | null): MatchCalendarEvent | null => {
  const start = matchStart(match);
  if (!start) return null;
  const address = text(match.location_text) ?? text(match.location) ?? "";
  const venue = address ? normalizeVenueLabel(address) || address : null;
  const format = formatName(match.match_format ?? match.format) ?? "Tennis match";
  const minutes = matchDurationMinutes(match) ?? CALENDAR_FALLBACK_MINUTES;
  return {
    title: venue ? `${format} at ${venue}` : format,
    start,
    end: new Date(start.getTime() + minutes * 60000),
    location: address,
    description: [`${format} on The Tennis Plan.`, link ? `Match details: ${link}` : null].filter(Boolean).join("\n"),
    timeZone: matchTimeZone(match),
    uid: `match-${match.id ?? start.getTime()}@thetennisplan.com`,
  };
};

const utcStamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** RFC 5545 text: backslash, semicolon, comma and newlines escaped. */
const icsText = (value: string) => value.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines over 75 octets folded, as calendars expect. */
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join("\r\n");
};

/**
 * The .ics file (Apple Calendar, Outlook). Times are UTC instants ("Z"), which every calendar
 * shows on its own clock correctly; no floating local times.
 */
export const icsContent = (event: MatchCalendarEvent, now = new Date()): string =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//The Tennis Plan//Match//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(event.start)}`,
    `DTEND:${utcStamp(event.end)}`,
    `SUMMARY:${icsText(event.title)}`,
    event.location ? `LOCATION:${icsText(event.location)}` : null,
    event.description ? `DESCRIPTION:${icsText(event.description)}` : null,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter((line): line is string => Boolean(line))
    .map(fold)
    .join("\r\n");

/** The same event as a Google Calendar link (UTC times, shown in the venue's zone). */
export const googleCalendarUrl = (event: MatchCalendarEvent): string => {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${utcStamp(event.start)}/${utcStamp(event.end)}`,
    details: event.description,
  });
  if (event.location) params.set("location", event.location);
  if (event.timeZone) params.set("ctz", event.timeZone);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

/** The status card's count: "7 of 8" (bold) and " · 1 spot left", " · 2 spots left" or " · Full". */
export const spotsSummary = (count: number, limit: number | null, open: number): { count: string; rest: string } => {
  if (!limit) return { count: String(count), rest: " in" };
  if (open <= 0) return { count: `${count} of ${limit}`, rest: " · Full" };
  return { count: `${count} of ${limit}`, rest: ` · ${open} spot${open === 1 ? "" : "s"} left` };
};

/** The host's primary button while spots are open: "Fill the last spot", "Fill 3 spots". */
export const fillLabel = (open: number): string => (open === 1 ? "Fill the last spot" : `Fill ${open} spots`);

/** The address under the venue's name: without the name itself or the country ("1341 Lake St, Venice, CA 90291"). */
export const matchStreetAddress = (match: Row): string | null => {
  const address = text(match.location_text) ?? text(match.location);
  if (!address) return null;
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean);
  const venue = matchVenueName(match);
  if (parts.length > 1 && venue && parts[0].toLowerCase() === venue.toLowerCase()) parts.shift();
  if (parts.length > 1 && /^(usa|us|united states( of america)?)$/i.test(parts[parts.length - 1])) parts.pop();
  const rest = parts.join(", ");
  return rest && rest.toLowerCase() !== (venue ?? "").toLowerCase() ? rest : null;
};

/** The match's coordinates, when it has usable ones. */
export const matchCoordinates = (match: Row): { lat: number; lng: number } | null => {
  const lat = coord(match.latitude, 90);
  const lng = coord(match.longitude, 180);
  return lat === null || lng === null ? null : { lat, lng };
};

/** Directions in Apple Maps, Google Maps and Waze: to the coordinates when there are some, else the address. */
export const directionLinks = (match: Row): { apple: string; google: string; waze: string } | null => {
  const point = matchCoordinates(match);
  const address = text(match.location_text) ?? text(match.location);
  if (!point && !address) return null;
  const destination = point ? `${point.lat},${point.lng}` : String(address);
  return {
    apple: `https://maps.apple.com/?daddr=${encodeURIComponent(destination)}`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`,
    waze: point
      ? `https://waze.com/ul?ll=${encodeURIComponent(destination)}&navigate=yes`
      : `https://waze.com/ul?q=${encodeURIComponent(destination)}&navigate=yes`,
  };
};

/**
 * Until Dec 2026 the New match flow sent balls "Host provides" for every open match without
 * asking. Those values aren't the host's word, so a "Host provides" saved before this cutoff is
 * treated as not set. Anything else (BYO, Rotate) was a real choice and stays.
 */
export const BALLS_DEFAULT_CUTOFF = "2026-12-03T08:00:00Z";

/** Who brings balls as the host said it, or "" when they didn't (see BALLS_DEFAULT_CUTOFF). */
export const matchBallsValue = (match: Row | null | undefined): string => {
  if (!match) return "";
  const raw = match.balls ?? match.ball_policy ?? match.ballPolicy ?? match.balls_policy ?? match.ballsPolicy ?? "";
  const value = typeof raw === "string" ? raw.trim() : raw ? String(raw) : "";
  if (!value) return "";
  const created = Date.parse(String(match.created_at ?? match.createdAt ?? ""));
  const automatic = value.toLowerCase() === "host provides" && (!Number.isFinite(created) || created < Date.parse(BALLS_DEFAULT_CUTOFF));
  return automatic ? "" : value;
};
