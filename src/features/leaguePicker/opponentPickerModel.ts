// "Who do you want to play?" (League match on the + sheet): the league opponents the player
// still has to play, best bets first (most free times shared this week), then the rest, each
// opening Arrange when there's a fixture to arrange, else a match with them. Pure, so it's tested.

import { bestBetLine, bestBetsWithTimes } from "../../utils/availabilityGrid";
import type { BestBet } from "../../api/availability";

export interface PickerOpponent {
  playerId: string;
  name: string;
  initials: string;
  profileImageUrl?: string | null;
  wins: number;
  losses: number;
}

export interface PickerRow {
  playerId: string;
  name: string;
  initials: string;
  photo: string | null;
  line: string;
  /** Arrange (propose times for the fixture) or a match with them (no fixture between you). */
  action: "arrange" | "propose";
}

/** "2–1 this season", "No results yet". */
export const recordLine = (player: Pick<PickerOpponent, "wins" | "losses">) =>
  player.wins + player.losses > 0 ? `${player.wins}–${player.losses} this season` : "No results yet";

/**
 * Best bets (opponents still to play who share free times with the player this week, in the
 * API's order) and everyone else still to play. Nobody twice; nobody already played.
 */
export const pickerRows = (
  stillToPlay: PickerOpponent[],
  bestBets: BestBet[] | null,
  arrangeableIds: string[],
): { best: PickerRow[]; rest: PickerRow[] } => {
  const arrangeable = new Set(arrangeableIds.map(String));
  const byId = new Map(stillToPlay.map((player) => [String(player.playerId), player]));
  const row = (player: PickerOpponent, line: string): PickerRow => ({
    playerId: String(player.playerId),
    name: player.name,
    initials: player.initials,
    photo: player.profileImageUrl ?? null,
    line,
    action: arrangeable.has(String(player.playerId)) ? "arrange" : "propose",
  });
  const best = bestBetsWithTimes(bestBets ?? [])
    .map((bet) => {
      const player = byId.get(String(bet.player_id));
      return player ? row(player, bestBetLine(bet) ?? recordLine(player)) : null;
    })
    .filter((value): value is PickerRow => value !== null);
  const shown = new Set(best.map((value) => value.playerId));
  const rest = stillToPlay.filter((player) => !shown.has(String(player.playerId))).map((player) => row(player, recordLine(player)));
  return { best, rest };
};
