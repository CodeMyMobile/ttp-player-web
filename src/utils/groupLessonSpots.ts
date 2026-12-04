// A group class's spots. A class with no player limit set (player_limit null, 0 or junk — every
// class made from a coach template without a max) takes anyone: it is never full and has no
// "n spots left". Before this, its spots were worked out as 0 and the class showed "Full".

/** The class's limit as a positive whole number, or null for "no limit". */
export const classSpotLimit = (playerLimit: unknown): number | null => {
  if (playerLimit === null || playerLimit === undefined || playerLimit === "") return null;
  const limit = Number(playerLimit);
  return Number.isInteger(limit) && limit > 0 ? limit : null;
};

/**
 * Spots left: from the API's open_spots when it sent one, else the limit minus who's booked;
 * null when the class has no limit (the API also sends open_spots null then, which Number()
 * would turn into 0).
 */
export const classSpotsLeft = (
  playerLimit: unknown,
  openSpots: unknown,
  bookedCount: number,
): number | null => {
  const limit = classSpotLimit(playerLimit);
  if (limit === null) return null;
  const open = openSpots === null || openSpots === undefined || openSpots === "" ? NaN : Number(openSpots);
  return Number.isFinite(open) ? Math.max(open, 0) : Math.max(limit - bookedCount, 0);
};

/** "3 spots left", "1 spot left"; null when there's no limit to count down. */
export const spotsLeftLabel = (spotsLeft: number | null): string | null =>
  spotsLeft === null ? null : `${spotsLeft} spot${spotsLeft === 1 ? "" : "s"} left`;
