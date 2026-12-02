// Who the viewer has already played in a league: anyone they have a result against, or a
// completed fixture with. A scheduled fixture is NOT played: leagues set those up for every
// pairing in advance, and they're exactly who's still to play (and who Arrange is for).
// Pure, so it's tested.

interface Fixture {
  player1_id?: unknown;
  player2_id?: unknown;
  player1_name?: string | null;
  player2_name?: string | null;
}

export const playedOpponentIdsOf = ({
  results,
  completed,
  isViewer,
}: {
  results: { winnerId: string; loserId: string }[];
  completed: Fixture[];
  /** Whether an id (and name, when there is one) is the viewer. */
  isViewer: (id: unknown, name?: string | null) => boolean;
}): Set<string> => {
  const played = new Set<string>();
  results.forEach((result) => {
    if (isViewer(result.winnerId)) played.add(String(result.loserId));
    if (isViewer(result.loserId)) played.add(String(result.winnerId));
  });
  completed.forEach((fixture) => {
    if (isViewer(fixture.player1_id, fixture.player1_name)) played.add(String(fixture.player2_id));
    if (isViewer(fixture.player2_id, fixture.player2_name)) played.add(String(fixture.player1_id));
  });
  return played;
};
