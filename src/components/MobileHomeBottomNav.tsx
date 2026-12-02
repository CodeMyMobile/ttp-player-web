import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Dumbbell,
  GraduationCap,
  Handshake,
  Home,
  Plus,
  Search,
  Store,
  Trophy,
  UserSearch,
  Users,
  Wrench,
  X,
  Swords,
  type LucideIcon,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { listMyLeagues } from "../api/leagues";
import { getAwaitingScores, type AwaitingScore } from "../api/awaitingScores";
import { useAuth } from "../context/AuthContext";
import { getStoredAuthToken } from "../services/authToken";
import { isHomeV2Enabled, isHomeV3Enabled, isMyWeekEnabled } from "../utils/featureFlags";
import { homeV3NavTabs, isTabActive, leaguesDestination, primaryNavTabs, type NavTabKey } from "../utils/navTabs";
import { useGaragePath } from "../features/points/useGaragePath";
import { isPlaySectionsEnabled } from "../utils/playSections";
import { badgeLabel, useMyWeekBadge } from "../features/myWeek/useMyWeek";
import {
  bookLessonDestination,
  logScoreDestination,
  newMatchOptions,
  PLAN_BUTTON_LABEL,
  planSheetActions,
  plusSheetActions,
  PLUS_ACTION_PATHS,
  workoutDestination,
  type NewMatchOption,
  type PlusAction,
  type PlusActionKey,
} from "../features/myWeek/plusSheet";
import { activeSeasons } from "../utils/leagueSeason";
import { readPlanProgress } from "../features/myWeek/trainingPlanProgress";
import { WEEK_TYPE_COLORS } from "../features/myWeek/typeColors";
import { getPlayerCoaches } from "../api/playerCalendar";
import { ANALYTICS_EVENTS, track } from "../utils/analytics";
import { todayYmd } from "../utils/dateTime";
import { readViewerId, useLadderStanding } from "../hooks/useHomeStatus";

import { usePlayCircleDot } from "../features/play/usePlayCircleDot";
import "./MobileHomeBottomNav.css";
import { openNewMatchSheet } from "../features/createMatch/openNewMatchSheet";
import { openLeagueOpponentSheet } from "../features/leaguePicker/openLeagueOpponentSheet";

// Global mobile bottom navigation — 5 slots with a center FAB:
//   [ Home ] [ Coaches ] [ + ] [ Leagues ] [ Schedule ]
//   [ Home ] [ Coaches ] [ + ] [ Play ] [ My Week ]   (My Week on: utils/navTabs, features/myWeek/plusSheet)
// The four tabs are role="tab"; the "+" is a plain button that opens the
// quick-action sheet. Mobile-only (CSS hides it >=768px). Rendered by
// MainLayout when mobileChrome="home" (and directly by the matches shell).

type TabDef = {
  key: string;
  label: string;
  icon: LucideIcon;
  // Simple route tabs navigate straight to `to`; Leagues resolves at click time.
  to?: string;
  // Active when the current path matches one of these prefixes.
  match: string[];
  onClick?: () => void;
};

const ACTION_ICONS: Record<PlusActionKey, LucideIcon> = {
  newMatch: CalendarPlus,
  findPlayers: UserSearch,
  bookLesson: GraduationCap,
  addWorkout: Dumbbell,
  createMatch: CalendarPlus,
  logScore: ClipboardList,
  findMatch: Search,
  bookRestring: Wrench,
  ladderChallenge: Swords,
};

/** A row of the Plan sheet's later steps, which aren't + actions (New match's type picker). */
type SheetRow = { key: string; label: string; subtitle: string; icon: LucideIcon; onClick: () => void };

const QuickActionSheet = ({
  actions,
  onClose,
  onAction,
  plan = false,
  title = "Plan",
  rows,
  onBack,
}: {
  actions: PlusAction[];
  onClose: () => void;
  onAction: (key: PlusActionKey) => void;
  /** Home v2's Plan sheet: a "Plan" title with a close button, and list rows with subtitles. */
  plan?: boolean;
  /** Plan sheet only: a later step's title, its rows in place of `actions`, and a way back. */
  title?: string;
  rows?: SheetRow[];
  onBack?: () => void;
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const touchStartY = useRef<number | null>(null);

  // Focus-trap: focus the first action on open, restore to the opener on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => opener?.focus?.();
  }, []);
  // ...and the first row again whenever the sheet moves to another step.
  useEffect(() => {
    sheetRef.current?.querySelector<HTMLElement>(".mbn-sheet__action")?.focus();
  }, [title]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = sheetRef.current?.querySelectorAll<HTMLElement>(
      'button, [href], [tabindex]:not([tabindex="-1"])',
    );
    if (!focusable || focusable.length === 0) return;
    const list = Array.from(focusable);
    const firstEl = list[0];
    const lastEl = list[list.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (event.shiftKey && active === firstEl) {
      event.preventDefault();
      lastEl.focus();
    } else if (!event.shiftKey && active === lastEl) {
      event.preventDefault();
      firstEl.focus();
    }
  };

  // Swipe-down to dismiss.
  const onTouchStart = (event: React.TouchEvent) => {
    touchStartY.current = event.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    if (touchStartY.current == null) return;
    const delta = (event.changedTouches[0]?.clientY ?? 0) - touchStartY.current;
    touchStartY.current = null;
    if (delta > 60) onClose();
  };

  return (
    <div
      className="mbn-sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onTouchEnd={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        className={`mbn-sheet${plan ? " mbn-sheet--plan" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={plan ? title : "Quick actions"}
        onKeyDown={onKeyDown}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div className="mbn-sheet__handle" aria-hidden="true" />
        {plan ? (
          <div className="mbn-sheet__head">
            {onBack ? (
              <button type="button" className="mbn-sheet__close mbn-sheet__back" aria-label="Back to Plan" onClick={onBack}>
                <ArrowLeft size={20} aria-hidden="true" />
              </button>
            ) : null}
            <h2 className="mbn-sheet__heading">{title}</h2>
            <button type="button" className="mbn-sheet__close" aria-label="Close" onClick={onClose}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <p className="mbn-sheet__title">Quick actions</p>
        )}
        {rows?.map((row) => (
          <button key={row.key} type="button" className="mbn-sheet__action" onClick={row.onClick}>
            <span className="mbn-sheet__action-icon">
              <row.icon size={22} />
            </span>
            <span className="mbn-sheet__action-text">
              <span className="mbn-sheet__action-label">{row.label}</span>
              <span className="mbn-sheet__action-sub">{row.subtitle}</span>
            </span>
          </button>
        ))}
        {(rows ? [] : actions).map((action) => {
          const Icon = ACTION_ICONS[action.key];
          const color = action.type ? WEEK_TYPE_COLORS[action.type] : null;
          return (
            <button key={action.key} type="button" className="mbn-sheet__action" onClick={() => onAction(action.key)}>
              <span
                className={`mbn-sheet__action-icon${action.tone === "success" ? " mbn-sheet__action-icon--success" : ""}`}
                style={color ? { background: color.soft, color: color.solid } : undefined}
              >
                <Icon size={plan ? 22 : 20} />
              </span>
              {plan ? (
                <span className="mbn-sheet__action-text">
                  <span className="mbn-sheet__action-label">{action.label}</span>
                  {action.subtitle ? <span className="mbn-sheet__action-sub">{action.subtitle}</span> : null}
                </span>
              ) : (
                action.label
              )}
              {plan && action.badge ? (
                <span className="mbn-sheet__badge" aria-label={`${action.badge} waiting`}>
                  {action.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/**
 * The Plan sheet with its items. Mounted only while open, so the ladder standing behind the
 * challenge item is asked for when the sheet opens, not on every page that shows the tab bar.
 */
const PlanSheet = ({
  viewerId,
  token,
  onClose,
  onAction,
  onNewMatch,
  onLogScore,
}: {
  viewerId: number | null;
  token: string | undefined;
  onClose: () => void;
  onAction: (key: PlusActionKey) => void;
  onNewMatch: (option: NewMatchOption) => void;
  /** Log a score, sent straight into the one waiting match when there is one. */
  onLogScore: (path: string) => void;
}) => {
  const { ratingState } = useLadderStanding(viewerId);
  // Played matches nobody has scored: "Your match vs Ana is waiting" (ttp-api /match-results/awaiting).
  const [awaiting, setAwaiting] = useState<AwaitingScore[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    getAwaitingScores({ token, signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setAwaiting(res.matches ?? []);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [token]);
  const [step, setStep] = useState<"plan" | "newMatch">("plan");
  // The player's running leagues, asked for when the sheet opens so New match can tell at
  // once whether there's a choice to make. Null while loading; a failure counts as none.
  const leaguesRef = useRef<Promise<NewMatchOption[]> | null>(null);
  const [options, setOptions] = useState<NewMatchOption[] | null>(null);
  useEffect(() => {
    const pending = listMyLeagues({ token })
      .then((res) => newMatchOptions(activeSeasons(res?.sections?.mine ?? [])))
      .catch(() => newMatchOptions([]));
    leaguesRef.current = pending;
    let live = true;
    void pending.then((next) => live && setOptions(next));
    return () => {
      live = false;
    };
  }, [token]);

  const chooseAction = async (key: PlusActionKey) => {
    if (key === "logScore") {
      track(ANALYTICS_EVENTS.planSheetTap, { item: key });
      onLogScore(logScoreDestination(awaiting));
      return;
    }
    if (key !== "newMatch") {
      onAction(key);
      return;
    }
    track(ANALYTICS_EVENTS.planSheetTap, { item: key });
    const choices = options ?? (await leaguesRef.current) ?? newMatchOptions([]);
    // Only Friendly: nothing to choose, so go straight to it.
    if (choices.length === 1) onNewMatch(choices[0]);
    else setStep("newMatch");
  };

  if (step === "newMatch" && options) {
    return (
      <QuickActionSheet
        plan
        title="New match"
        actions={[]}
        rows={options.map((option) => ({
          key: option.key,
          label: option.label,
          subtitle: option.subtitle,
          icon: option.type === "league" ? Trophy : Handshake,
          onClick: () => onNewMatch(option),
        }))}
        onBack={() => setStep("plan")}
        onClose={onClose}
        onAction={onAction}
      />
    );
  }
  return (
    <QuickActionSheet
      plan
      actions={planSheetActions({ onLadder: ratingState === "rated", awaiting })}
      onClose={onClose}
      onAction={(key) => void chooseAction(key)}
    />
  );
};

const TAB_ICONS: Record<NavTabKey, LucideIcon> = {
  home: Home,
  coaches: Users,
  leagues: Trophy,
  schedule: CalendarDays,
  play: Trophy,
  "my-week": CalendarDays,
  garage: Store,
};

const MobileHomeBottomNav = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);

  const token = useMemo(
    () =>
      user?.session?.access_token ??
      user?.access_token ??
      user?.token ??
      getStoredAuthToken({ preferScheme: "token" }) ??
      undefined,
    [user],
  );

  // Resolve the player's league context the same way the Leagues tab does:
  // exactly one league → that league; zero or many → the /leagues list acts as
  // the picker. Fails open to the list on error.
  const resolveLeagues = useCallback(async () => {
    try {
      const res = await listMyLeagues({ token });
      return res.leagues ?? [];
    } catch {
      return [];
    }
  }, [token]);

  // Leagues tab: 1 league → straight to its dashboard; else → the list picker.
  const goLeagues = useCallback(async () => {
    navigate(leaguesDestination(await resolveLeagues()));
  }, [navigate, resolveLeagues]);

  // The + sheet (features/myWeek/plusSheet). Book a lesson and Add a workout are decided when
  // tapped: the player's coaches, and where they are in the training plan.
  const onPlusAction = useCallback(
    async (key: PlusActionKey) => {
      setSheetOpen(false);
      track(ANALYTICS_EVENTS.planSheetTap, { item: key });
      if (key === "bookLesson") {
        const coaches = await getPlayerCoaches({ perPage: 25, page: 1 }).catch(() => []);
        navigate(bookLessonDestination(coaches));
        return;
      }
      if (key === "addWorkout") {
        navigate(workoutDestination(readPlanProgress(), todayYmd()));
        return;
      }
      // New match / Create a match: the sheet, over this page.
      if ((key === "newMatch" || key === "createMatch") && openNewMatchSheet()) return;
      const path = PLUS_ACTION_PATHS[key];
      if (path) navigate(path);
    },
    [navigate],
  );

  // New match's type picker (Plan sheet): Friendly opens the create flow, League match who to play.
  const onNewMatch = useCallback(
    (option: NewMatchOption) => {
      setSheetOpen(false);
      track(ANALYTICS_EVENTS.newMatchType, { type: option.type });
      // Friendly opens the New match sheet when it's on (VITE_CREATE_V2); else the full page.
      if (option.type === "friendly" && openNewMatchSheet()) return;
      // League match: "Who do you want to play?" for that league (tick players, then a time and court).
      if (option.type === "league" && option.leagueId && openLeagueOpponentSheet({ leagueId: option.leagueId, leagueName: option.subtitle })) return;
      navigate(option.path);
    },
    [navigate],
  );

  const isActive = (prefixes: string[]) => isTabActive(location.pathname, prefixes);

  // Home v2: the + has no visible label and opens the Plan sheet.
  const planOn = isHomeV2Enabled();
  const openSheet = () => {
    setSheetOpen(true);
    track(ANALYTICS_EVENTS.planSheetOpen);
  };

  // Play and My Week replace Leagues and Schedule while My Week is on (utils/navTabs).
  const myWeekOn = isMyWeekEnabled();
  // Things only this player can answer: invites, stale invites they sent, league matches due.
  const waitingCount = useMyWeekBadge(myWeekOn && Boolean(token));
  // Home v3: Home, Play, Garage, My Week on a phone (the desktop bar keeps today's tabs).
  const homeV3On = isHomeV3Enabled();
  const garagePath = useGaragePath(homeV3On && Boolean(token));
  const navTabs = homeV3On ? homeV3NavTabs(garagePath, isPlaySectionsEnabled()) : primaryNavTabs(myWeekOn, isPlaySectionsEnabled());
  const tabs: TabDef[] = navTabs.map((tab) => ({
    ...tab,
    icon: TAB_ICONS[tab.key],
    onClick: tab.key === "leagues" ? goLeagues : undefined,
  }));

  // A dot on Play when someone the player knows has a new open match (features/play).
  const playTab = tabs.find((tab) => tab.key === "play");
  const playDot = usePlayCircleDot(Boolean(playTab) && Boolean(token), Boolean(playTab) && isActive(playTab?.match ?? []));

  const renderTab = (tab: TabDef) => {
    const active = isActive(tab.match);
    const dot = tab.key === "play" && playDot;
    const Icon = tab.icon;
    return (
      <button
        key={tab.key}
        type="button"
        role="tab"
        aria-selected={active}
        aria-label={dot ? `${tab.label}, new from your circle` : tab.label}
        className={`mbn__tab${active ? " is-active" : ""}`}
        onClick={() => (tab.onClick ? tab.onClick() : tab.to && navigate(tab.to))}
      >
        <span className="mbn__icon">
          <Icon size={26} />
          {dot ? <span className="mbn__dot" aria-hidden="true" /> : null}
          {tab.key === "my-week" && waitingCount > 0 ? (
            <span className="mbn__badge" aria-label={`${waitingCount} waiting on you`}>
              {badgeLabel(waitingCount)}
            </span>
          ) : null}
        </span>
        <span className="mbn__label">{tab.label}</span>
      </button>
    );
  };

  return (
    <>
      <nav className={`mbn${planOn ? " mbn--v2" : ""}`} role="tablist" aria-label="Mobile navigation">
        {renderTab(tabs[0])}
        {renderTab(tabs[1])}
        <div className={`mbn__fab-slot${planOn ? "" : " mbn__fab-slot--labeled"}`}>
          <button
            type="button"
            className="mbn__fab"
            aria-label={planOn ? PLAN_BUTTON_LABEL : "Plan"}
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            onClick={openSheet}
          >
            <Plus size={28} />
          </button>
          {/* Home v2 drops the visible name; the button's label says what's inside. */}
          {planOn ? null : (
            <span className="mbn__label mbn__fab-label" aria-hidden="true">
              Plan
            </span>
          )}
        </div>
        {renderTab(tabs[2])}
        {renderTab(tabs[3])}
      </nav>

      {sheetOpen && planOn ? (
        <PlanSheet
          viewerId={readViewerId(user)}
          token={token}
          onClose={() => setSheetOpen(false)}
          onAction={(key) => void onPlusAction(key)}
          onNewMatch={onNewMatch}
          onLogScore={(path) => {
            setSheetOpen(false);
            navigate(path);
          }}
        />
      ) : sheetOpen ? (
        <QuickActionSheet
          actions={plusSheetActions(myWeekOn)}
          onClose={() => setSheetOpen(false)}
          onAction={(key) => void onPlusAction(key)}
        />
      ) : null}
    </>
  );
};

export default MobileHomeBottomNav;
