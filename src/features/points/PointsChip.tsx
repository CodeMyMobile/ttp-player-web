import { Coins } from "lucide-react";
import { Link } from "react-router-dom";

import type { HomePointsState } from "./useHomePoints";
import { plural } from "./pointsMath";

/**
 * The header's points pill on home: a coin and the balance at The Tennis Garage, linking
 * to /points. Shown only once the balance has loaded; never while loading, when points
 * are off, or after an error, so the header never jumps or shows a wrong number.
 */
export function PointsChip({ state }: { state: HomePointsState }) {
  if (state.status !== "ready" || !state.wallet) return null;
  const points = Number(state.wallet.points || 0);
  return (
    <Link className="app-nav__points" to="/points" aria-label={`${plural(points, "point")}, view details`}>
      <Coins size={16} aria-hidden="true" />
      <span>{points.toLocaleString()}</span>
    </Link>
  );
}
