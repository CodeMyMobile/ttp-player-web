// "Who do you want to play?" opens over the current page from the + sheet's League match row,
// through a window event that LeagueOpponentSheetRoot (mounted once in App) listens for.
export const LEAGUE_OPPONENT_SHEET_EVENT = "ttp:league-opponent-sheet";

export interface LeagueOpponentSheetTarget {
  leagueId: string;
  leagueName: string | null;
}

export const openLeagueOpponentSheet = (target: LeagueOpponentSheetTarget) => {
  if (typeof window === "undefined" || !target.leagueId) return false;
  window.dispatchEvent(new CustomEvent<LeagueOpponentSheetTarget>(LEAGUE_OPPONENT_SHEET_EVENT, { detail: target }));
  return true;
};
