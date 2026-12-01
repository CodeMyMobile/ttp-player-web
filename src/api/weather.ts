import { request } from "./http";

export interface Forecast {
  temperature_f: number | null;
  short_forecast: string | null;
  /** NWS's isDaytime for that hour; false after sunset. Absent from older API builds. */
  is_daytime?: boolean | null;
  /** The hour's wind, the top of NWS's range ("10 to 15 mph" -> 15). */
  wind_mph?: number | null;
}

/**
 * The forecast for the hour of `at` (the event's wall clock at the venue, "2026-12-05T15:00")
 * at `lat`,`lng` (ttp-api GET /players/me/weather, from the National Weather Service). Null
 * when there's none: outside the US, more than about a week out, or NWS unavailable.
 */
export const getWeather = ({ lat, lng, at, token, signal }: { lat: number; lng: number; at: string; token?: string; signal?: AbortSignal }) =>
  request<{ forecast: Forecast | null }>("/players/me/weather", {
    token,
    signal,
    query: { lat: String(lat), lng: String(lng), at },
  });
