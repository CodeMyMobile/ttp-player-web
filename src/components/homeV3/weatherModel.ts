// Weather for home v3's "Up next": which place and hour to ask about, and the words for the
// answer ("64° sunny"). No coordinates for the venue: no weather (never a guess from the city).
// Pure, so it's tested.
import type { Forecast } from "../../api/weather";
import type { UpNextEntry } from "../../utils/homeUpNext";

export interface WeatherQuery {
  lat: number;
  lng: number;
  /** The event's wall clock at the venue: "2026-12-05T15:00". */
  at: string;
}

type Row = Record<string, unknown>;

const coord = (value: unknown, limit: number): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit && number !== 0 ? number : null;
};

const pad = (value: number) => String(value).padStart(2, "0");

/** A Date as "YYYY-MM-DDTHH:mm" on the browser's clock. */
const localClock = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** An instant as "YYYY-MM-DDTHH:mm" on the clock of an IANA time zone; null if it's unknown. */
const zoneClock = (date: Date, timeZone: string): string | null => {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return `${read("year")}-${read("month")}-${read("day")}T${read("hour")}:${read("minute")}`;
  } catch {
    return null;
  }
};

/**
 * Where and when to ask. A match's time is an instant, read on its venue's time zone when it
 * has one; a lesson's time is already the venue's wall clock (the week read its digits onto
 * the browser's clock), so it's read back the same way.
 */
export const weatherQuery = (entry: UpNextEntry | null): WeatherQuery | null => {
  if (!entry || entry.item.time.kind !== "fixed") return null;
  const raw = (entry.item.raw && typeof entry.item.raw === "object" ? entry.item.raw : {}) as Row;
  const lat = coord(raw.latitude, 90);
  const lng = coord(raw.longitude, 180);
  if (lat === null || lng === null) return null;
  const start = new Date(entry.item.time.startsAt);
  const zone = entry.item.source === "match" && typeof raw.timezone === "string" && raw.timezone.trim() ? raw.timezone.trim() : null;
  const at = (zone ? zoneClock(start, zone) : null) ?? localClock(start);
  return { lat, lng, at };
};

/** "64° sunny", "58° chance light rain"; null when there's nothing to say. */
export const weatherLabel = (forecast: Forecast | null | undefined): string | null => {
  if (!forecast) return null;
  const temperature = Number(forecast.temperature_f);
  const summary = String(forecast.short_forecast ?? "").trim().toLowerCase();
  const parts = [Number.isFinite(temperature) && forecast.temperature_f !== null ? `${Math.round(temperature)}°` : null, summary || null];
  return parts.some(Boolean) ? parts.filter(Boolean).join(" ") : null;
};
