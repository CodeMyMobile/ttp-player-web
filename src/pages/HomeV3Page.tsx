import { useMemo, useState } from "react";
import { lessonsHomePath } from "../utils/lessonsPaths";
import AppNav from "../components/AppNav";
import MobileHomeBottomNav from "../components/MobileHomeBottomNav";
import { ShortcutRow } from "../components/homeV3/ShortcutRow";
import { UpNextCard } from "../components/homeV3/UpNextCard";
import { ComingUp, useComingUp } from "../components/homeV3/ComingUp";
import { TipsRow, useHomeTips } from "../components/homeV3/TipsRow";
import { tipTeaser } from "../features/tips/tipsModel";
import { LessonsAndCoaches } from "../components/homeV3/LessonsAndCoaches";
import { homeCoachRows, homeLessonRows, tennisPlanCoachIds } from "../components/homeV3/lessonsModel";
import { useHomeCoaches } from "../components/homeV3/useHomeCoaches";
import { useLevelMatchedLessons } from "../features/leagueDashboard/useLevelMatchedLessons";
import { YourCircle } from "../components/homeV3/YourCircle";
import { YourLeague } from "../components/homeV3/YourLeague";
import { YourRacket } from "../components/homeV3/YourRacket";
import { useRacketDue } from "../components/homeV3/useRacketDue";
import { circleActivityRows, circleRows as mergeCircleRows, circleWinRows, playersNearLine } from "../components/homeV3/circleModel";
import { useCircleWins } from "../components/homeV3/useCircleWins";
import { homeLeagueRows } from "../components/homeV3/leagueModel";
import { latestLines } from "../components/homeV3/latestModel";
import { useLeagueLatest } from "../components/homeV3/useLeagueLatest";
import { upNextCard } from "../components/homeV3/upNextModel";
import { useUpNextWeather } from "../components/homeV3/useUpNextWeather";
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
import { isHomeFindPlayersEnabled, isHomePointsEnabled, isTipsEnabled } from "../utils/featureFlags";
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
  const upNextEntries = useMemo(() => buildUpNext(week.days, Date.now()), [week.days]);
  // The forecast for it (National Weather Service, through the API), when its venue has
  // coordinates and it's within about a week.
  const weather = useUpNextWeather(upNextEntries.hero);
  const upNext = useMemo(() => upNextCard(upNextEntries, weather), [upNextEntries, weather]);

  // Leagues the player plays in (active memberships), with place, played and weeks left.
  const { seasons, loading: seasonsLoading } = useActiveSeasons(user);
  const leagueRows = useMemo(() => homeLeagueRows(seasons), [seasons]);
  // Latest: proposals to answer, then recent results with moves in the table.
  const leagueLatest = useLeagueLatest(leagueRows.map((row) => row.id));
  const latest = useMemo(
    () => latestLines(leagueLatest, viewerId === null || viewerId === undefined ? null : Number(viewerId)),
    [leagueLatest, viewerId],
  );

  // Your circle: open matches people they know are in, then how many players are near them
  // (Find Players' count, as home v2's carousel showed).
  const bookedKeys = useMemo(
    () => bookedKeysFromWeekItems([...week.days.flatMap((day) => day.items), ...week.later]),
    [week.days, week.later],
  );
  const circle = usePlayerCircle(viewerId);
  // Then recent wins by people in the circle ("Artur won 6–4, 7–5 · now TPR 4.1").
  const circleWins = useCircleWins(Boolean(viewerId));
  const circleRows = useMemo(
    () => mergeCircleRows(circleActivityRows(circle.data, { bookedKeys }), circleWinRows(circleWins)),
    [circle.data, bookedKeys, circleWins],
  );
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

  // Lessons and coaches: classes that fit their level (the lessons page's rule), and coaches
  // (theirs first) once the Coaches toggle is opened. Our own classes are tagged.
  const matched = useLevelMatchedLessons({ enabled: Boolean(viewerId), leagueLabel: null });
  const levelNumber = matched.level === null ? null : Number(matched.level);
  const lessonRows = useMemo(
    () => homeLessonRows(matched.lessons, levelNumber, tennisPlanCoachIds(import.meta.env?.VITE_TENNIS_PLAN_COACH_IDS)),
    [matched.lessons, levelNumber],
  );
  const [coachesOpened, setCoachesOpened] = useState(false);
  const coachData = useHomeCoaches(coachesOpened);
  const coachRows = useMemo(() => homeCoachRows(coachData.mine, coachData.suggested), [coachData.mine, coachData.suggested]);

  // Coming up: leagues still taking sign-ups.
  const comingUp = useComingUp(Boolean(viewerId));
  // Tips: our own tip videos (VITE_TIPS), once any are published.
  const tips = useHomeTips(isTipsEnabled());
  // Up next's tip before a match: one that suits its format, not yet watched.
  const hero = upNextEntries.hero;
  const teaser = useMemo(() => {
    if (!hero) return null;
    const raw = (hero.item.raw && typeof hero.item.raw === "object" ? hero.item.raw : {}) as Record<string, unknown>;
    return tipTeaser(
      {
        source: hero.item.source,
        startsAt: hero.item.time.kind === "fixed" ? hero.item.time.startsAt : null,
        matchFormat: raw.match_format ?? raw.format,
      },
      tips,
    );
  }, [hero, tips]);

  return (
    <div className="player-home home-v3">
      {/* Logo, location, points, notifications, avatar; no greeting on a phone. */}
      <AppNav homeHeader hideMobileNewMatch onNewMatch={undefined} onBack={undefined} pointsChip={<PointsChip state={points} />} />
      <ShortcutRow shopPath={points.shopPath} />

      <main className="home-v3__main" aria-label="Home">
        <UpNextCard card={upNext} loading={week.loading} teaser={teaser} />
        <YourLeague rows={leagueRows} loading={seasonsLoading} latest={latest} />
        <YourRacket racket={racket} pointsOff={pointsOff} />
        <YourCircle
          rows={circleRows}
          playersLine={playersNearLine(playersTotal)}
          playersHref={findPlayersHref(playersRadius)}
          loading={circle.loading}
        />
        <LessonsAndCoaches
          level={matched.level}
          lessons={lessonRows}
          lessonsLoaded={matched.loaded}
          lessonsLink={{ to: lessonsHomePath(), state: matched.linkState }}
          coaches={coachRows}
          coachesLoading={coachData.loading}
          onOpenCoaches={() => setCoachesOpened(true)}
        />
        <TipsRow tips={tips} />
        <ComingUp rows={comingUp} />
      </main>

      {findPlayersOn ? connect.modals : null}

      <MobileHomeBottomNav />
    </div>
  );
}
