import { useMemo } from "react";
import AppNav from "../components/AppNav";
import MobileHomeBottomNav from "../components/MobileHomeBottomNav";
import { ShortcutRow } from "../components/homeV3/ShortcutRow";
import { UpNextCard } from "../components/homeV3/UpNextCard";
import { YourLeague } from "../components/homeV3/YourLeague";
import { homeLeagueRows } from "../components/homeV3/leagueModel";
import { upNextCard } from "../components/homeV3/upNextModel";
import { useMyWeek } from "../features/myWeek/useMyWeek";
import { buildUpNext } from "../utils/homeUpNext";
import { useAuth } from "../context/AuthContext";
import { readViewerId, useActiveSeasons } from "../hooks/useHomeStatus";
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

  // The week, from My Week's shared load: Up next reads the same list as the My Week tab.
  const week = useMyWeek({ enabled: true });
  const upNext = useMemo(() => upNextCard(buildUpNext(week.days, Date.now())), [week.days]);

  // Leagues the player plays in (active memberships), with place, played and weeks left.
  const { seasons, loading: seasonsLoading } = useActiveSeasons(user);
  const leagueRows = useMemo(() => homeLeagueRows(seasons), [seasons]);

  return (
    <div className="player-home home-v3">
      {/* Logo, location, points, notifications, avatar; no greeting on a phone. */}
      <AppNav homeHeader hideMobileNewMatch onNewMatch={undefined} onBack={undefined} pointsChip={<PointsChip state={points} />} />
      <ShortcutRow shopPath={points.shopPath} />

      <main className="home-v3__main" aria-label="Home">
        <UpNextCard card={upNext} loading={week.loading} />
        <YourLeague rows={leagueRows} loading={seasonsLoading} />
      </main>

      <MobileHomeBottomNav />
    </div>
  );
}
