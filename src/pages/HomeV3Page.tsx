import AppNav from "../components/AppNav";
import MobileHomeBottomNav from "../components/MobileHomeBottomNav";
import { ShortcutRow } from "../components/homeV3/ShortcutRow";
import { useAuth } from "../context/AuthContext";
import { readViewerId } from "../hooks/useHomeStatus";
import { PointsChip } from "../features/points/PointsChip";
import { useHomePoints } from "../features/points/useHomePoints";
import { isHomePointsEnabled } from "../utils/featureFlags";
import "./HomeV3Page.css";

/**
 * The next home page (VITE_HOME_V3; design docs/Refined.dc.html), built one section at a
 * time: header and shortcuts first, then Up next, your league, your racket, your circle,
 * picked for you, lessons and coaches, and coming up. Off by default; ?homev3=1 tries it.
 */
export default function HomeV3Page() {
  // AuthContext is plain JS; type just what home reads.
  const { user } = useAuth() as { user?: Parameters<typeof readViewerId>[0] };
  const viewerId = readViewerId(user);

  // Points at The Tennis Garage: the header chip, and the Shop shortcut's page.
  const points = useHomePoints({ enabled: isHomePointsEnabled() && Boolean(viewerId) });

  return (
    <div className="player-home home-v3">
      {/* Logo, location, points, notifications, avatar; no greeting on a phone. */}
      <AppNav homeHeader hideMobileNewMatch onNewMatch={undefined} onBack={undefined} pointsChip={<PointsChip state={points} />} />
      <ShortcutRow shopPath={points.shopPath} />

      <main className="home-v3__main" aria-label="Home" />

      <MobileHomeBottomNav />
    </div>
  );
}
