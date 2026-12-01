import { useMemo } from "react";
import AppNav from "../components/AppNav";
import MobileHomeBottomNav from "../components/MobileHomeBottomNav";
import { ShortcutRow } from "../components/homeV3/ShortcutRow";
import { UpNextCard } from "../components/homeV3/UpNextCard";
import { YourCircle } from "../components/homeV3/YourCircle";
import { YourLeague } from "../components/homeV3/YourLeague";
import { YourRacket } from "../components/homeV3/YourRacket";
import { useRacketDue } from "../components/homeV3/useRacketDue";
import { circleActivityRows, playersNearLine } from "../components/homeV3/circleModel";
import { homeLeagueRows } from "../components/homeV3/leagueModel";
import { upNextCard } from "../components/homeV3/upNextModel";
import { useMyWeek } from "../features/myWeek/useMyWeek";
import { buildUpNext } from "../utils/homeUpNext";
import { useAuth } from "../context/AuthContext";
import { readViewerId, useActiveSeasons, usePlayerCircle } from "../hooks/useHomeStatus";
import useHomePlayers from "../hooks/useHomePlayers";
import usePlayerConnect from "../hooks/usePlayerConnect";
import { bookedKeysFromWeekItems } from "../utils/homeBookingState";
import { DEFAULT_HOME_RADIUS_MILES, findPlayersHref } from "../utils/homePlayerSuggestions";
import { PointsChip } from "../features/points/PointsChip";
import { useHomePoints } from "../features/points/useHomePoints";
import { isHomeFindPlayersEnabled, isHomePointsEnabled } from "../utils/featureFlags";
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

  // Your circle: open matches people they know are in, then how many players are near them
  // (Find Players' count, as home v2's carousel showed).
  const bookedKeys = useMemo(
    () => bookedKeysFromWeekItems([...week.days.flatMap((day) => day.items), ...week.later]),
    [week.days, week.later],
  );
  const circle = usePlayerCircle(viewerId);
  const circleRows = useMemo(() => circleActivityRows(circle.data, { bookedKeys }), [circle.data, bookedKeys]);
  const findPlayersOn = isHomeFindPlayersEnabled();
  const connect = usePlayerConnect({ enabled: findPlayersOn, source: "home" });
  const homePlayers = useHomePlayers({
    enabled: findPlayersOn,
    token: connect.playerToken,
    viewer: connect.matchProfile,
    viewerLoaded: connect.matchProfileCheckLoaded,
  });
  const playersTotal =
    homePlayers.status === "ready" && (homePlayers.state === "suggestions" || homePlayers.state === "hidden") ? homePlayers.total : null;
  const playersRadius = homePlayers.status === "ready" ? homePlayers.radiusMiles : DEFAULT_HOME_RADIUS_MILES;

  // Your racket: only when one is due a restring. Points take money off only at the shop
  // whose wallet home shows (the Garage).
  const { racket } = useRacketDue(Boolean(viewerId));
  const redeemableCents = Number(points.wallet?.redeemable_cents || 0);
  const garageId = Number(points.summary?.vendor?.id || 0);
  const pointsOff =
    racket && points.status === "ready" && redeemableCents > 0 && garageId && racket.vendorId === garageId
      ? `$${redeemableCents % 100 === 0 ? redeemableCents / 100 : (redeemableCents / 100).toFixed(2)} off with points`
      : null;

  return (
    <div className="player-home home-v3">
      {/* Logo, location, points, notifications, avatar; no greeting on a phone. */}
      <AppNav homeHeader hideMobileNewMatch onNewMatch={undefined} onBack={undefined} pointsChip={<PointsChip state={points} />} />
      <ShortcutRow shopPath={points.shopPath} />

      <main className="home-v3__main" aria-label="Home">
        <UpNextCard card={upNext} loading={week.loading} />
        <YourLeague rows={leagueRows} loading={seasonsLoading} />
        <YourRacket racket={racket} pointsOff={pointsOff} />
        <YourCircle
          rows={circleRows}
          playersLine={playersNearLine(playersTotal)}
          playersHref={findPlayersHref(playersRadius)}
          loading={circle.loading}
        />
      </main>

      {findPlayersOn ? connect.modals : null}

      <MobileHomeBottomNav />
    </div>
  );
}
