import { useEffect, useState } from "react";

import { getWeather } from "../../api/weather";
import { getStoredAuthToken } from "../../services/authToken";
import type { UpNextEntry } from "../../utils/homeUpNext";
import { weatherLabel, weatherQuery } from "./weatherModel";

/**
 * "64° sunny" for Up next's booking, or null: no coordinates, no forecast that far out,
 * outside the US, or any failure (the line just leaves it out). Asked once per place and hour.
 */
export function useUpNextWeather(entry: UpNextEntry | null): string | null {
  const query = weatherQuery(entry);
  const key = query ? `${query.lat},${query.lng},${query.at}` : "";
  const [state, setState] = useState<{ key: string; label: string | null }>({ key: "", label: null });

  useEffect(() => {
    if (!key || !query) return undefined;
    const controller = new AbortController();
    getWeather({ ...query, token: getStoredAuthToken() ?? undefined, signal: controller.signal })
      .then((response) => setState({ key, label: weatherLabel(response?.forecast) }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, label: null });
      });
    return () => controller.abort();
    // The key stands for the query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state.key === key ? state.label : null;
}
