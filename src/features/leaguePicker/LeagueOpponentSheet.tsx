import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import { ChevronRight, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Avatar } from "../../components/Avatar";
import { useAuth } from "../../context/AuthContext";
import { readViewerId } from "../../hooks/useHomeStatus";
import { useBestBets } from "../leagueDashboard/useBestBets";
import { useLeagueDashboard } from "../leagueDashboard/useLeagueDashboard";
import { LEAGUE_OPPONENT_SHEET_EVENT, type LeagueOpponentSheetTarget } from "./openLeagueOpponentSheet";
import { pickerRows, type PickerRow } from "./opponentPickerModel";
import "../createMatch/NewMatchSheet.css";
import "../inviteSheet/InviteSheet.css";

const DISMISS_DRAG_PX = 110;

/** The signed-in user as stored at login, for their id when the auth context hasn't one yet. */
const storedUser = () => {
  try {
    return JSON.parse(window.localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};

/**
 * "Who do you want to play?" (League match on the + sheet): best bets first, then everyone
 * else still to play; a tap goes straight to Arrange for that opponent (or, with no fixture
 * between you, a match with them), with links to who's looking and the league.
 */
export function LeagueOpponentSheet({ target, onClose }: { target: LeagueOpponentSheetTarget; onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth() as { user?: unknown };
  const viewerId = readViewerId(user) ?? readViewerId(storedUser());
  const { data, loading, error } = useLeagueDashboard(target.leagueId);
  const bestBets = useBestBets(data?.summary.id, Boolean(data) && !data?.summary.archived);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const go = useCallback(
    (path: string, state?: unknown) => {
      onClose();
      navigate(path, state ? { state } : undefined);
    },
    [navigate, onClose],
  );

  const leagueName = data?.summary.name || target.leagueName || "Your league";
  const unplayed = new Set((data?.nextMoveContext.unplayed_opponents ?? []).map((opponent) => String(opponent.playerId)));
  // Never the player themself, whatever the league's data says.
  const stillToPlay = (data?.roster ?? []).filter(
    (player) => unplayed.has(String(player.playerId)) && (viewerId === null || String(player.playerId) !== String(viewerId)),
  );
  const { best, rest } = pickerRows(stillToPlay, bestBets.status === "ready" ? bestBets.data.opponents : null, data?.arrangeableOpponentIds ?? []);
  const noTimes = bestBets.status === "ready" && !bestBets.data.has_availability;

  const pick = (row: PickerRow) => {
    if (row.action === "arrange") {
      go(`/leagues/${target.leagueId}/arrange/${row.playerId}`);
      return;
    }
    // No fixture between you: a match with them, as the league page's Propose a match does.
    go("/matches/create", {
      connectIntent: {
        invitee: { id: row.playerId, name: row.name },
        senderLevel: "",
        suggestedAvailability: [],
        preferredCourt: null,
        source: "league-players",
        senderName: leagueName,
      },
    });
  };

  const person = (row: PickerRow) => (
    <button key={row.playerId} type="button" className="nm-person" onClick={() => pick(row)}>
      <Avatar name={row.name} src={row.photo} id={row.playerId} size={40} decorative />
      <span className="nm-option__text">
        <span className="nm-person__name">{row.name}</span>
        <span className="nm-option__sub">{row.line}</span>
      </span>
      <ChevronRight size={18} className="nm-option__chevron" aria-hidden="true" />
    </button>
  );

  let body;
  if (error && !data) body = <p className="nm-help">The league couldn't be loaded. Close this and try again.</p>;
  else if (loading && !data) body = <p className="nm-help">Loading your league…</p>;
  else if (!(data?.roster ?? []).some((player) => viewerId === null || String(player.playerId) !== String(viewerId)))
    body = <p className="nm-help">Nobody else is in {leagueName} yet. Check back once players have joined.</p>;
  else if (!best.length && !rest.length)
    body = (
      <p className="nm-help">
        You've played everyone in {leagueName}. See who's looking for a match, or open the league.
      </p>
    );
  else
    body = (
      <div className="nm-when">
        {best.length ? (
          <div className="nm-group">
            <p className="nm-group__label">Best bets this week</p>
            {best.map(person)}
          </div>
        ) : null}
        {noTimes ? (
          <p className="inv-note">
            Set when you can play to see who's free at the same times.{" "}
            <button type="button" className="nm-link" onClick={() => go("/settings/availability")}>
              Set your times
            </button>
          </p>
        ) : null}
        {rest.length ? (
          <div className="nm-group">
            <p className="nm-group__label">{best.length ? "Everyone else to play" : "Still to play"}</p>
            {rest.map(person)}
          </div>
        ) : null}
      </div>
    );

  return (
    <div className="nm-root" role="presentation">
      <div className="nm-backdrop" aria-hidden="true" onClick={onClose} />
      <section
        ref={panelRef}
        className="nm-sheet inv-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lo-title"
        tabIndex={-1}
        style={{ transform: drag ? `translateY(${drag}px)` : undefined }}
      >
        <div
          className="nm-drag"
          onTouchStart={(event: TouchEvent) => {
            dragStart.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchMove={(event: TouchEvent) => {
            if (dragStart.current !== null) setDrag(Math.max(0, (event.touches[0]?.clientY ?? 0) - dragStart.current));
          }}
          onTouchEnd={() => {
            const dismiss = drag > DISMISS_DRAG_PX;
            dragStart.current = null;
            setDrag(0);
            if (dismiss) onClose();
          }}
        >
          <div className="nm-grabber" aria-hidden="true" />
        </div>
        <div className="inv-head">
          <span className="inv-head__text">
            <h1 id="lo-title" className="inv-title">
              Who do you want to play?
            </h1>
            <span className="inv-subline">League match · {leagueName}</span>
          </span>
          <button type="button" className="nm-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="nm-body">{body}</div>
        <div className="nm-footer">
          <div className="nm-footer__pair">
            <button type="button" className="nm-btn nm-btn--quiet" onClick={() => go(`/leagues/${target.leagueId}/match-browser`)}>
              Who's looking
            </button>
            <button type="button" className="nm-btn nm-btn--quiet" onClick={() => go(`/leagues/${target.leagueId}/dashboard`)}>
              Open league
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/** Mounted once in App: opens on openLeagueOpponentSheet(), and gives focus back on close. */
export function LeagueOpponentSheetRoot() {
  const [target, setTarget] = useState<LeagueOpponentSheetTarget | null>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const show = (event: Event) => {
      const detail = (event as CustomEvent<LeagueOpponentSheetTarget>).detail;
      if (!detail?.leagueId) return;
      opener.current = document.activeElement;
      setTarget(detail);
    };
    window.addEventListener(LEAGUE_OPPONENT_SHEET_EVENT, show);
    return () => window.removeEventListener(LEAGUE_OPPONENT_SHEET_EVENT, show);
  }, []);
  const close = useCallback(() => {
    setTarget(null);
    const element = opener.current;
    if (element instanceof HTMLElement && element.isConnected) setTimeout(() => element.focus(), 0);
  }, []);
  if (!target) return null;
  return <LeagueOpponentSheet key={target.leagueId} target={target} onClose={close} />;
}

export default LeagueOpponentSheetRoot;
