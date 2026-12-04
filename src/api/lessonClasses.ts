import { request } from "./http";

/** Lessons v2 (VITE_LESSONS_V2): ttp-api GET /api/lessons/classes. Public; signed in adds `viewer`. */

export interface ClassLevel {
  min: number;
  max: number;
  /** "3.5–4.5", "4.0+". */
  label: string;
}

export interface ClassWeather {
  temperature_f: number | null;
  short_forecast: string | null;
  is_daytime: boolean | null;
  wind_mph: number | null;
  rain_chance: number | null;
}

export interface LessonClass {
  id: number;
  title: string;
  format: "open" | "restricted";
  /** Venue date, "2026-12-05". */
  date: string | null;
  /** Venue wall clock, "2026-12-05T08:00:00". */
  starts_at: string | null;
  ends_at: string | null;
  duration_minutes: number | null;
  /** Null: all levels. */
  level: ClassLevel | null;
  coach: {
    id: number;
    slug: string | null;
    name: string | null;
    first_name: string | null;
    photo_url: string | null;
    certifications: string[];
  };
  venue: {
    location_id: number | null;
    name: string | null;
    address: string | null;
    lat: number | null;
    lng: number | null;
    distance_miles: number | null;
  };
  spots: {
    /** Null: no limit. */
    limit: number | null;
    left: number | null;
    full: boolean;
    waitlist_count: number;
  };
  price_cents: number | null;
  pack_from_per_class_cents: number | null;
  weather: ClassWeather | null;
  booked_by_me: boolean;
}

export interface LessonClassList {
  time_zone: string;
  /** Today at the venues, "2026-12-04". */
  today: string;
  from: string;
  days: number;
  /** Signed in: the player's level (NTRP), or null when they haven't one. */
  viewer: { level: number | null } | null;
  pack_reward: { max_credit_cents: number; max_points: number; shop_name: string } | null;
  classes: LessonClass[];
}

export const getLessonClasses = ({
  token,
  lat,
  lng,
  signal,
}: {
  token?: string | null;
  lat?: number | null;
  lng?: number | null;
  signal?: AbortSignal;
}) => {
  const query: Record<string, string> = { days: "14" };
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    query.lat = String(lat);
    query.lng = String(lng);
  }
  return request<LessonClassList>("/lessons/classes", { token: token || undefined, signal, query });
};
