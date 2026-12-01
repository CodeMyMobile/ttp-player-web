import { useEffect, useState } from "react";

import { getCheckLocation } from "../../api/playerHome";
import { fetchPlayerCoaches } from "../../api/playerCoaches";
import { normalizeStatus } from "../../hooks/useCoachRoster";
import { getStoredAuthToken } from "../../services/authToken";
import { getStoredLocation, getStoredLocationRadius } from "../../utils/userLocation";

type Row = Record<string, unknown>;

const listOf = (payload: unknown): Row[] => {
  if (Array.isArray(payload)) return payload as Row[];
  const container = (payload ?? {}) as Row;
  for (const key of ["data", "results", "coaches", "items"]) {
    if (Array.isArray(container[key])) return container[key] as Row[];
  }
  return [];
};

/**
 * For home v3's Coaches toggle: the player's accepted coaches (My Coaches), and the API's
 * matched suggestions near them (the scored list Find Coaches shows; none without a
 * location). Loaded only once the toggle is opened.
 */
export function useHomeCoaches(enabled: boolean): { loading: boolean; mine: Row[]; suggested: Row[] } {
  const [state, setState] = useState<{ loading: boolean; mine: Row[]; suggested: Row[] }>({ loading: enabled, mine: [], suggested: [] });

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const token = getStoredAuthToken() ?? undefined;
    const position = getStoredLocation();
    setState((current) => ({ ...current, loading: true }));
    Promise.all([
      token
        ? fetchPlayerCoaches({ token, perPage: 20, page: 1 })
            .then((rows) => (rows as Row[]).filter((row) => normalizeStatus(row) === "accepted"))
            .catch(() => [] as Row[])
        : Promise.resolve([] as Row[]),
      token && position
        ? getCheckLocation({
            token,
            perPage: 6,
            page: 1,
            position: { latitude: position.latitude, longitude: position.longitude, latitudeDelta: 0.25, longitudeDelta: 0.25 },
            radius: getStoredLocationRadius() ?? undefined,
          })
            .then(listOf)
            .catch(() => [] as Row[])
        : Promise.resolve([] as Row[]),
    ]).then(([mine, suggested]) => {
      if (!cancelled) setState({ loading: false, mine, suggested });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}
