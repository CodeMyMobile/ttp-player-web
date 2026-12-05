// "Who do you want to play?" (League match on the + sheet): the league opponents the player
// still has to play, best bets first (most free times shared this week), then the rest. The
// player ticks one or more, picks a time and court, and that creates a league match with them
// all invited; then come the league players looking at around the same time and place. Pure, so
// it's tested.

import { bestBetLine, bestBetsWithTimes } from "../../utils/availabilityGrid";
import type { BestBet } from "../../api/availability";
import type { LeagueMatchSuggestion } from "../../api/leagues";
import { choiceInstant, courtTitle, timeChipLabel, type PlaceChoice, type TimeChoice } from "../createMatch/createMatchModel";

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
): { best: PickerRow[]; rest: PickerRow[] } => {
  const byId = new Map(stillToPlay.map((player) => [String(player.playerId), player]));
  const row = (player: PickerOpponent, line: string): PickerRow => ({
    playerId: String(player.playerId),
    name: player.name,
    initials: player.initials,
    photo: player.profileImageUrl ?? null,
    line,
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

/** Ticks or unticks one player. */
export const toggleId = (picked: string[], id: string) =>
  picked.includes(id) ? picked.filter((value) => value !== id) : [...picked, id];

/** "Next · 3 players", or a prompt while nobody's ticked. */
export const pickButtonLabel = (count: number) =>
  count === 0 ? "Pick who to invite" : `Next · ${count} player${count === 1 ? "" : "s"}`;

/**
 * POST /leagues/:id/match-needs for the times and courts: the first time as the player's wall
 * clock plus their zone (the API reads them in that zone), the first court with where it is, and
 * any more of either as time_options / location_options for the opponent to pick from (the first
 * to accept picks, as on a casual match).
 */
export const matchNeedBody = (times: TimeChoice[], places: PlaceChoice[], timezone?: string) => {
  const [choice, ...moreTimes] = times;
  const [place, ...morePlaces] = places;
  if (!choice || !place) throw new Error("A league match needs a time and a court.");
  return {
    date: choice.date,
    time: choice.time,
    location: place.location_text,
    latitude: place.latitude ?? null,
    longitude: place.longitude ?? null,
    visibility: "league" as const,
    ...(timezone ? { timezone } : {}),
    ...(moreTimes.length ? { time_options: moreTimes.map((more) => choiceInstant(more).toISOString()) } : {}),
    ...(morePlaces.length ? { location_options: morePlaces } : {}),
  };
};

/** "Invites sent to Danny" / "to Danny and Kai" / "to Danny, Kai and 2 others". */
export const invitedLine = (names: string[]) => {
  const first = names.map((name) => name.split(" ")[0] || name);
  if (first.length <= 1) return `Invite sent to ${first[0] ?? "1 player"}`;
  if (first.length === 2) return `Invites sent to ${first[0]} and ${first[1]}`;
  if (first.length === 3) return `Invites sent to ${first[0]}, ${first[1]} and ${first[2]}`;
  return `Invites sent to ${first[0]}, ${first[1]} and ${first.length - 2} others`;
};

export interface LookingRow {
  suggestionId: string;
  playerId: string;
  name: string;
  line: string;
}

/**
 * League players with an open match around the same time and place ("Also looking around
 * then"), closest in time first as the API sends them: only ones still open, one per player,
 * never the player themself or anyone they've just invited (they're already asked).
 */
export const lookingRows = (
  suggestions: LeagueMatchSuggestion[],
  viewerId: string | null,
  invitedIds: string[],
): LookingRow[] => {
  const skip = new Set([...invitedIds.map(String), ...(viewerId ? [String(viewerId)] : [])]);
  const seen = new Set<string>();
  const rows: LookingRow[] = [];
  for (const suggestion of suggestions) {
    const playerId = suggestion.suggested_player_id != null ? String(suggestion.suggested_player_id) : "";
    if (!playerId || skip.has(playerId) || seen.has(playerId)) continue;
    if (suggestion.is_available === false || (suggestion.status && suggestion.status !== "open")) continue;
    seen.add(playerId);
    const when =
      suggestion.match_date && suggestion.match_time ? timeChipLabel({ date: suggestion.match_date, time: suggestion.match_time }) : null;
    const where = suggestion.match_location ? courtTitle(String(suggestion.match_location)) : null;
    rows.push({
      suggestionId: String(suggestion.id),
      playerId,
      name: suggestion.player_name || "A league player",
      line: [when, where].filter(Boolean).join(" · "),
    });
  }
  return rows;
};
