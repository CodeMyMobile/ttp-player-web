import { useState } from "react";
import { X } from "lucide-react";
import { Link } from "react-router-dom";

import type { HomePointsState } from "./useHomePoints";
import { showIntroBanner } from "./pointsMath";
import { dismissIntro, isIntroDismissed } from "./pointsStorage";

/**
 * The one-time "New: earn points..." banner at the top of home. Gone once dismissed (kept
 * in the browser) and once the player has earned points by playing or shopping. Welcome
 * points don't count, so everyone given those still sees it once.
 */
export function PointsIntroBanner({ state }: { state: HomePointsState }) {
  const [dismissed, setDismissed] = useState(isIntroDismissed);
  if (state.status !== "ready" || !state.shopName) return null;
  if (!showIntroBanner({ dismissed, wallet: state.wallet })) return null;

  return (
    <aside className="home-points-intro" aria-label="New: points">
      <p>
        <strong>New:</strong> earn points for organising matches and shopping at {state.shopName}.{" "}
        <Link to="/points#how-to-earn">See how it works</Link>
      </p>
      <button
        type="button"
        className="home-points-intro__close"
        aria-label="Dismiss"
        onClick={() => {
          dismissIntro();
          setDismissed(true);
        }}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  );
}
