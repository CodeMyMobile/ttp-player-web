/**
 * The Play tab's dot: open matches people the player knows are in (GET /matches/circle, which
 * already leaves out matches they're on, full ones, and anything past the next 14 days) that
 * have come up since they last opened Play. Opening any Play section marks what's there seen.
 *
 * Pure, so it's tested; storage and fetching live in usePlayCircleDot.
 */

export const CIRCLE_SEEN_STORAGE_KEY = "ttp_play_circle_seen";
/** Fired when Play marks matches seen, so both navs drop the dot at once. */
export const CIRCLE_SEEN_EVENT = "ttp:play-circle-seen";
/** Enough to cover the API's 5 at a time for weeks, without growing for ever. */
const MAX_SEEN = 60;

/** The circle response's match ids, as strings. */
export const circleMatchIds = (response: unknown): string[] => {
  const matches = (response as { matches?: unknown } | null)?.matches;
  if (!Array.isArray(matches)) return [];
  return matches
    .map((match) => (match && typeof match === "object" ? (match as { match_id?: unknown }).match_id : null))
    .filter((id) => id !== null && id !== undefined && String(id) !== "")
    .map(String);
};

/** Whether any of these matches hasn't been seen on Play yet. */
export const hasUnseenCircleMatch = (ids: string[], seen: string[]): boolean => {
  const known = new Set(seen);
  return ids.some((id) => !known.has(id));
};

/** The seen list after opening Play: these first, then the older ones, capped. */
export const markCircleSeen = (ids: string[], seen: string[]): string[] => {
  const next = [...ids, ...seen.filter((id) => !ids.includes(id))];
  return Array.from(new Set(next)).slice(0, MAX_SEEN);
};

/** Parses the stored list; anything unreadable is an empty list. */
export const parseSeen = (raw: string | null): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
};
