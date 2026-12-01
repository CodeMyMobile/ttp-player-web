import { useEffect, useState } from "react";

import { getCircleResults, type CircleWin } from "../../api/circle";

/** Recent wins by people in the circle; none on failure (the section shows what it has). */
export function useCircleWins(enabled: boolean): CircleWin[] {
  const [wins, setWins] = useState<CircleWin[]>([]);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    getCircleResults({ signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) setWins(Array.isArray(response?.results) ? response.results : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setWins([]);
      });
    return () => controller.abort();
  }, [enabled]);
  return wins;
}
