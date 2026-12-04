// Where a player's shown level came from (the API's level_source, ttp-api #547), so a played
// 4.5 can be told from a 5.0 someone picked for themselves.
const SOURCE_LABELS: Record<string, string> = {
  results: "from results",
  self: "self-rated",
  quiz: "quiz",
  coach: "coach-rated",
  verified: "verified",
  vouched: "vouched for",
};

/** "self-rated", "from results", …; null for an unknown or missing source. */
export const levelSourceLabel = (source: unknown): string | null =>
  typeof source === "string" ? SOURCE_LABELS[source] ?? null : null;

/**
 * "✓ 4.5 verified" when the level is verified (results, 3 vouches, or a coach or admin: the API's
 * level_verified), else "5.0 · self-rated" / "3.5 · quiz"; the level alone when the source is
 * unknown; null without a level.
 */
export const levelWithSource = (
  level: string | number | null | undefined,
  source: unknown,
  verified = false,
): string | null => {
  if (level === null || level === undefined || level === "") return null;
  if (verified) return `✓ ${level} verified`;
  const label = levelSourceLabel(source);
  return label ? `${level} · ${label}` : String(level);
};
