import { request } from "./http";
import { getStoredAuthToken } from "../services/authToken";
import type { PlayAgainMatch } from "../features/createMatch/createMatchModel";

export interface CourtYouPlay {
  location_text: string;
  latitude: number | null;
  longitude: number | null;
  matches_played: number;
  last_played_at: string;
  distance_miles: number | null;
}

export interface NearbyCourt {
  id: number;
  name: string;
  area: string | null;
  latitude: number;
  longitude: number;
  distance_miles: number;
}

export interface MatchPointsSummary {
  enabled: boolean;
  vendor?: { id: number; name: string };
  host_points?: number;
  player_points?: number;
  monthly_cap?: number;
  point_value_cents?: number;
  organised_this_month?: number;
  played_this_month?: number;
}

/** What the New match sheet needs when it opens (ttp-api GET /player/match-create-context). */
export interface MatchCreateContext {
  play_again: PlayAgainMatch[];
  your_courts: CourtYouPlay[];
  nearby: NearbyCourt[];
  /** "15:00" on the venue's clock, or null. */
  usual_start: string | null;
  /** Per format ("dingles", "round_robin"), the players in the host's last match of it. */
  player_limits: Record<string, number>;
  points: MatchPointsSummary;
}

export const EMPTY_CREATE_CONTEXT: MatchCreateContext = { play_again: [], your_courts: [], nearby: [], usual_start: null, player_limits: {}, points: { enabled: false } };

export const getMatchCreateContext = (position: { latitude: number; longitude: number } | null, signal?: AbortSignal) =>
  request<MatchCreateContext>("/player/match-create-context", {
    token: getStoredAuthToken() ?? undefined,
    signal,
    query: position ? { lat: String(position.latitude), lng: String(position.longitude) } : undefined,
  }).then((data) => ({ ...EMPTY_CREATE_CONTEXT, ...(data ?? {}) }));
