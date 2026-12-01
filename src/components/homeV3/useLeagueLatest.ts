import { useEffect, useState } from "react";

import { getLeagueLatest } from "../../api/leagues";
import { getStoredAuthToken } from "../../services/authToken";
import type { LeagueLatest } from "./latestModel";

/**
 * "Latest" for each league the player is in (GET /leagues/:id/latest). A league that fails
 * just adds nothing: the section shows what it has.
 */
export function useLeagueLatest(leagueIds: string[]): LeagueLatest[] {
  const key = leagueIds.join(",");
  const [state, setState] = useState<{ key: string; leagues: LeagueLatest[] }>({ key: "", leagues: [] });

  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const token = getStoredAuthToken() ?? undefined;
    Promise.all(
      key.split(",").map((leagueId) =>
        getLeagueLatest({ leagueId, token, signal: controller.signal })
          .then((response) => ({ leagueId, results: response?.results ?? [], requests: response?.requests ?? [] }))
          .catch(() => null),
      ),
    ).then((leagues) => {
      if (!controller.signal.aborted) {
        setState({ key, leagues: leagues.filter((league): league is LeagueLatest => league !== null) });
      }
    });
    return () => controller.abort();
  }, [key]);

  return state.key === key ? state.leagues : [];
}
