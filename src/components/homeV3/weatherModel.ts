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

export type WeatherIcon = "sun" | "moon" | "partSun" | "partMoon" | "cloud" | "rain" | "wind";

export interface WeatherView {
  /** "64° sunny", "58° showers · windy", "61° clear". */
  text: string;
  /** Null for anything without one of ours (fog, snow, storms): text only. */
  icon: WeatherIcon | null;
  /** Amber text for sunny and partly sunny daytime weather, grey for the rest. */
  warm: boolean;
}

/** Wind over this is "windy". */
export const WINDY_MPH = 15;

type Condition = "sunny" | "partly cloudy" | "cloudy" | "showers" | "rain" | "clear";

/** NWS's phrase as one of a few short words, or null when it isn't one of them. */
const conditionOf = (phrase: string, day: boolean): Condition | null => {
  const text = phrase.toLowerCase();
  if (!text) return null;
  if (/thunder|snow|sleet|ice|flurr|fog|haze|smoke|dust|blizzard|hail/.test(text)) return null;
  if (/shower/.test(text)) return "showers";
  if (/rain|drizzle/.test(text)) return "rain";
  if (/partly (sunny|cloudy|clear)/.test(text)) return "partly cloudy";
  if (/mostly cloudy|cloudy|overcast/.test(text)) return "cloudy";
  if (/sunny|clear|fair/.test(text)) return day ? "sunny" : "clear";
  return null;
};

/**
 * What Up next shows for the forecast: the temperature and a short condition, an icon, and
 * whether it's warm-coloured. Night (NWS's isDaytime false) gets a moon, not a sun. Wind over
 * 15 mph adds "· windy" and the wind icon. A phrase we don't map is shown as NWS says it,
 * lower case, with no icon. Null when there's nothing to show.
 */
export const weatherView = (forecast: Forecast | null | undefined): WeatherView | null => {
  if (!forecast) return null;
  const temperature = Number(forecast.temperature_f);
  const hasTemperature = forecast.temperature_f !== null && forecast.temperature_f !== undefined && Number.isFinite(temperature);
  const phrase = String(forecast.short_forecast ?? "").trim();
  const day = forecast.is_daytime !== false;
  const condition = conditionOf(phrase, day);
  const windy = Number(forecast.wind_mph) > WINDY_MPH;
  const words = condition ?? (phrase ? phrase.toLowerCase() : null);
  const text = [hasTemperature ? `${Math.round(temperature)}°` : null, words, windy ? "· windy" : null].filter(Boolean).join(" ");
  if (!text) return null;
  const icon: WeatherIcon | null = windy
    ? "wind"
    : condition === "sunny"
      ? "sun"
      : condition === "clear"
        ? "moon"
        : condition === "partly cloudy"
          ? day ? "partSun" : "partMoon"
          : condition === "cloudy"
            ? "cloud"
            : condition === "showers" || condition === "rain"
              ? "rain"
              : null;
  return { text, icon, warm: day && (condition === "sunny" || condition === "partly cloudy") };
};

/** The words alone ("64° sunny"), for places that don't draw the icon. */
export const weatherLabel = (forecast: Forecast | null | undefined): string | null => weatherView(forecast)?.text ?? null;
