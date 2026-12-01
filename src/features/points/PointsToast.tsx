import { useEffect, useState } from "react";
import { Coins, X } from "lucide-react";

import type { HomePointsState } from "./useHomePoints";
import { earnedToast } from "./pointsMath";
import { readLastSeenPoints, writeLastSeenPoints } from "./pointsStorage";

const SHOW_FOR_MS = 5000;

/**
 * "+25 points for organising a match": shown briefly when the balance at The Tennis
 * Garage went up since home last saw it, naming why from the newest history entry. Never
 * for spending or expiry, and not on the very first visit (nothing seen yet). The balance
 * seen is saved each time, so each rise shows once.
 */
export function PointsToast({ state }: { state: HomePointsState }) {
  const [message, setMessage] = useState<string | null>(null);
  const points = state.status === "ready" ? Number(state.wallet?.points || 0) : null;

  useEffect(() => {
    if (points === null || state.status !== "ready") return;
    const text = earnedToast(readLastSeenPoints(), state.wallet);
    writeLastSeenPoints(points);
    if (text) setMessage(text);
    // Only when the balance itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(null), SHOW_FOR_MS);
    return () => window.clearTimeout(timer);
  }, [message]);

  return (
    <div className="home-points-toast-region" role="status" aria-live="polite">
      {message ? (
        <div className="home-points-toast">
          <Coins size={18} aria-hidden="true" />
          <span>{message}</span>
          <button type="button" className="home-points-toast__close" aria-label="Dismiss" onClick={() => setMessage(null)}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
