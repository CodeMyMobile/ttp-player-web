/**
 * Whether the viewer is organising a match on home's Up next card, whether it's singles,
 * and how many spots are still open, read from the raw match a booked week item keeps
 * (features/myWeek/adapters: raw is the match row). Null for anything that isn't the
 * viewer's own match.
 */
const ACTIVE = new Set(["hosting", "confirmed"]);

export interface HostedMatchInfo {
  hosting: boolean;
  singles: boolean;
  /** Spots still open, or null when the match has no player limit. */
  openSpots: number | null;
}

type Row = Record<string, unknown>;

export const hostedMatchInfo = (
  item: { source?: string; raw?: unknown } | null | undefined,
  viewerId: number | null,
): HostedMatchInfo | null => {
  if (!item || item.source !== "match" || viewerId === null) return null;
  const match = item.raw && typeof item.raw === "object" ? (item.raw as Row) : null;
  if (!match || Number(match.host_id) !== Number(viewerId)) return null;
  const limit = Number(match.player_limit);
  const participants = Array.isArray(match.participants) ? (match.participants as Row[]) : [];
  const active = participants.filter((row) => ACTIVE.has(String(row.status ?? ""))).length;
  const singles = /single/i.test(String(match.match_format ?? "")) || limit === 2;
  return {
    hosting: true,
    singles,
    openSpots: Number.isFinite(limit) && limit > 0 ? Math.max(0, limit - Math.max(active, 1)) : null,
  };
};
