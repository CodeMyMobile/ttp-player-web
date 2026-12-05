import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import { Check, ChevronLeft, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  acceptLeagueMatchSuggestion,
  createLeagueMatchNeed,
  sendLeagueMatchNeedInvites,
  type LeagueMatchSuggestion,
} from "../../api/leagues";
import { EMPTY_CREATE_CONTEXT, getMatchCreateContext, type MatchCreateContext } from "../../api/matchCreate";
import { Avatar } from "../../components/Avatar";
import { useAuth } from "../../context/AuthContext";
import { readViewerId } from "../../hooks/useHomeStatus";
import { getStoredAuthToken } from "../../services/authToken";
import { getStoredLocation } from "../../utils/userLocation";
import {
  blankDraft,
  courtTitle,
  defaultTime,
  timeChipLabel,
  togglePlace,
  type MatchDraft,
  type PlaceChoice,
} from "../createMatch/createMatchModel";
import { StepWhen, whenProblem } from "../createMatch/StepWhen";
import { StepWhere } from "../createMatch/StepWhere";
import { useBestBets } from "../leagueDashboard/useBestBets";
import { useLeagueDashboard } from "../leagueDashboard/useLeagueDashboard";
import { LEAGUE_OPPONENT_SHEET_EVENT, type LeagueOpponentSheetTarget } from "./openLeagueOpponentSheet";
import { invitedLine, lookingRows, matchNeedBody, pickButtonLabel, pickerRows, toggleId, type PickerRow } from "./opponentPickerModel";
import "../createMatch/NewMatchSheet.css";
import "../inviteSheet/InviteSheet.css";

const DISMISS_DRAG_PX = 110;

type Step = "pick" | "when" | "where" | "done";

const TITLES: Record<Step, string> = {
  pick: "Who do you want to play?",
  when: "When?",
  where: "Where?",
  done: "Match created",
};

/** The signed-in user as stored at login, for their id when the auth context hasn't one yet. */
const storedUser = () => {
  try {
    return JSON.parse(window.localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};

const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};

const token = () => getStoredAuthToken() ?? undefined;

interface Created {
  matchId: string;
  suggestions: LeagueMatchSuggestion[];
  /** Whether the invites went out; false leaves the match up with a Try again. */
  invited: boolean;
}

/**
 * League match on the + sheet: tick who to play (one, several, or everyone still to play), pick
 * a time and a court, and that creates a league match with them all invited (the first to accept
 * gets it). Then: league players looking around the same time and place, to play instead.
 */
export function LeagueOpponentSheet({ target, onClose }: { target: LeagueOpponentSheetTarget; onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth() as { user?: unknown };
  const viewerId = readViewerId(user) ?? readViewerId(storedUser());
  const { data, loading, error } = useLeagueDashboard(target.leagueId);
  const bestBets = useBestBets(data?.summary.id, Boolean(data) && !data?.summary.archived);
  const [step, setStep] = useState<Step>("pick");
  const [picked, setPicked] = useState<string[]>([]);
  const [draft, setDraft] = useState<MatchDraft>(blankDraft);
  // Which time option When is editing, and whether Where's taps add courts rather than pick one.
  const [editingTime, setEditingTime] = useState(0);
  const [pickingPlaces, setPickingPlaces] = useState(false);
  const [context, setContext] = useState<MatchCreateContext | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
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

  // The player's courts and courts nearby, for Where (as the New match sheet has them).
  useEffect(() => {
    const controller = new AbortController();
    getMatchCreateContext(getStoredLocation(), controller.signal).then(setContext, () => {
      if (!controller.signal.aborted) setContext(EMPTY_CREATE_CONTEXT);
    });
    return () => controller.abort();
  }, []);

  const go = useCallback(
    (path: string) => {
      onClose();
      navigate(path);
    },
    [navigate, onClose],
  );

  const leagueName = data?.summary.name || target.leagueName || "Your league";
  const unplayed = new Set((data?.nextMoveContext.unplayed_opponents ?? []).map((opponent) => String(opponent.playerId)));
  // Never the player themself, whatever the league's data says.
  const stillToPlay = (data?.roster ?? []).filter(
    (player) => unplayed.has(String(player.playerId)) && (viewerId === null || String(player.playerId) !== String(viewerId)),
  );
  const { best, rest } = pickerRows(stillToPlay, bestBets.status === "ready" ? bestBets.data.opponents : null);
  const everyone = [...best, ...rest];
  const noTimes = bestBets.status === "ready" && !bestBets.data.has_availability;
  const pickedNames = everyone.filter((row) => picked.includes(row.playerId)).map((row) => row.name);

  const toWhen = () => {
    setDraft((current) => (current.times.length ? current : { ...current, times: [defaultTime(context?.usual_start ?? null)] }));
    setStep("when");
  };

  const sendInvites = async (matchId: string) => {
    await sendLeagueMatchNeedInvites({ leagueId: target.leagueId, matchId, token: token(), body: { player_ids: picked, message: "" } });
  };

  const create = async () => {
    if (!draft.times.length || !draft.places.length || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const response = await createLeagueMatchNeed({ leagueId: target.leagueId, token: token(), body: matchNeedBody(draft.times, draft.places, browserZone()) });
      const matchId = String(response.match.id);
      const suggestions = response.suggestions ?? [];
      try {
        await sendInvites(matchId);
        setCreated({ matchId, suggestions, invited: true });
      } catch {
        // The match is up; only the invites need another go.
        setCreated({ matchId, suggestions, invited: false });
      }
      setStep("done");
    } catch {
      setFailure("The match couldn't be created. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const retryInvites = async () => {
    if (!created || busy) return;
    setBusy(true);
    try {
      await sendInvites(created.matchId);
      setCreated({ ...created, invited: true });
    } catch {
      // Still not sent: the note stays.
    } finally {
      setBusy(false);
    }
  };

  const playInstead = async (suggestionId: string) => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const response = await acceptLeagueMatchSuggestion({ suggestionId, token: token() });
      go(`/matches/${response.matchId}`);
    } catch {
      setFailure("That match has just been taken or cancelled. Yours is still on.");
      setConfirming(null);
    } finally {
      setBusy(false);
    }
  };

  const back = () => {
    setFailure(null);
    setStep(step === "where" ? "when" : "pick");
  };

  const person = (row: PickerRow) => {
    const on = picked.includes(row.playerId);
    return (
      <button
        key={row.playerId}
        type="button"
        role="checkbox"
        aria-checked={on}
        className={`nm-person${on ? " nm-person--on" : ""}`}
        onClick={() => setPicked((current) => toggleId(current, row.playerId))}
      >
        <Avatar name={row.name} src={row.photo} id={row.playerId} size={40} decorative />
        <span className="nm-option__text">
          <span className="nm-person__name">{row.name}</span>
          <span className="nm-option__sub">{row.line}</span>
        </span>
        <span className={`nm-tick${on ? " nm-tick--on" : ""}`} aria-hidden="true">
          {on ? <Check size={14} strokeWidth={3} /> : null}
        </span>
      </button>
    );
  };

  let body;
  let footer;
  if (step === "pick") {
    const allOn = everyone.length > 0 && everyone.every((row) => picked.includes(row.playerId));
    if (error && !data) body = <p className="nm-help">The league couldn't be loaded. Close this and try again.</p>;
    else if (loading && !data) body = <p className="nm-help">Loading your league…</p>;
    else if (!(data?.roster ?? []).some((player) => viewerId === null || String(player.playerId) !== String(viewerId)))
      body = <p className="nm-help">Nobody else is in {leagueName} yet. Check back once players have joined.</p>;
    else if (!everyone.length)
      body = <p className="nm-help">You've played everyone in {leagueName}. See who's looking for a match, or open the league.</p>;
    else
      body = (
        <div className="nm-when">
          <div className="nm-group__head">
            <p className="nm-group__label">
              {everyone.length} still to play{picked.length ? ` · ${picked.length} selected` : ""}
            </p>
            <button type="button" className="nm-link" onClick={() => setPicked(allOn ? [] : everyone.map((row) => row.playerId))}>
              {allOn ? "Clear all" : "Select all"}
            </button>
          </div>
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
              {best.length ? <p className="nm-group__label">Everyone else to play</p> : null}
              {rest.map(person)}
            </div>
          ) : null}
        </div>
      );
    footer = everyone.length ? (
      <button type="button" className="nm-btn nm-btn--primary" disabled={!picked.length} onClick={toWhen}>
        {pickButtonLabel(picked.length)}
      </button>
    ) : (
      <div className="nm-footer__pair">
        <button type="button" className="nm-btn nm-btn--quiet" onClick={() => go(`/leagues/${target.leagueId}/match-browser`)}>
          Who's looking
        </button>
        <button type="button" className="nm-btn nm-btn--quiet" onClick={() => go(`/leagues/${target.leagueId}/dashboard`)}>
          Open league
        </button>
      </div>
    );
  } else if (step === "when") {
    const problem = whenProblem(draft.times);
    body = (
      <StepWhen
        draft={draft}
        editing={Math.min(editingTime, Math.max(0, draft.times.length - 1))}
        onEditing={setEditingTime}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        noLength
      />
    );
    footer = (
      <>
        {problem && draft.times.length ? (
          <p className="nm-footer__line nm-footer__line--warn">{problem}</p>
        ) : draft.times.length > 1 ? (
          <p className="nm-footer__line">{draft.times.length} times for them to pick from</p>
        ) : draft.times[0] ? (
          <p className="nm-footer__line">{timeChipLabel(draft.times[0])}</p>
        ) : null}
        <button type="button" className="nm-btn nm-btn--primary" disabled={Boolean(problem)} onClick={() => setStep("where")}>
          Next
        </button>
      </>
    );
  } else if (step === "where") {
    const picking = pickingPlaces || draft.places.length > 1;
    // One court: a tap picks it. After "+ Add another place option", taps add or remove courts.
    const pick = (place: PlaceChoice) =>
      setDraft((current) => ({ ...current, places: picking ? togglePlace(current.places, place) : [place] }));
    body = <StepWhere context={context} places={draft.places} picking={picking} onPicking={setPickingPlaces} onPick={pick} />;
    footer = (
      <>
        {failure ? <p className="nm-footer__line nm-footer__line--warn">{failure}</p> : null}
        <button type="button" className="nm-btn nm-btn--primary" disabled={!draft.places.length || busy} onClick={create}>
          {!draft.places.length ? "Pick a court" : busy ? "Creating…" : pickedNames.length === 1 ? "Create & invite" : `Create & invite ${pickedNames.length}`}
        </button>
      </>
    );
  } else if (created) {
    const choice = draft.times.length === 1 ? draft.times[0] : null;
    const place = draft.places.length === 1 ? draft.places[0] : null;
    const looking = lookingRows(created.suggestions, viewerId === null ? null : String(viewerId), picked);
    body = (
      <div className="nm-when">
        {created.invited ? (
          <p className="inv-note inv-note--done">
            {invitedLine(pickedNames)}.{" "}
            {draft.times.length > 1 || draft.places.length > 1
              ? "The first to accept picks the time and court, and gets the match."
              : "The first to accept gets the match."}
          </p>
        ) : (
          <p className="inv-note">
            Your match is up, but the invites didn't send.{" "}
            <button type="button" className="nm-link" disabled={busy} onClick={retryInvites}>
              Try again
            </button>
          </p>
        )}
        <p className="inv-lead">
          {[
            choice ? timeChipLabel(choice) : `${draft.times.length} times`,
            place ? courtTitle(place.location_text) : `${draft.places.length} courts`,
            leagueName,
          ].join(" · ")}
        </p>
        <div className="nm-group">
          <p className="nm-group__label">Also looking around then</p>
          {looking.length ? (
            looking.map((row) =>
              confirming === row.suggestionId ? (
                <div key={row.suggestionId} className="nm-note-box inv-confirm">
                  <p className="inv-lead">
                    Play {row.name.split(" ")[0]} ({row.line}) instead? This cancels your match and the invites you just sent.
                  </p>
                  <div className="nm-footer__pair">
                    <button type="button" className="nm-btn nm-btn--quiet" disabled={busy} onClick={() => setConfirming(null)}>
                      Keep mine
                    </button>
                    <button type="button" className="nm-btn nm-btn--dark" disabled={busy} onClick={() => playInstead(row.suggestionId)}>
                      {busy ? "Joining…" : `Play ${row.name.split(" ")[0]}`}
                    </button>
                  </div>
                </div>
              ) : (
                <button key={row.suggestionId} type="button" className="nm-person" onClick={() => setConfirming(row.suggestionId)}>
                  <Avatar name={row.name} src={null} id={row.playerId} size={40} decorative />
                  <span className="nm-option__text">
                    <span className="nm-person__name">{row.name}</span>
                    <span className="nm-option__sub">{row.line}</span>
                  </span>
                  <span className="nm-link">Play instead</span>
                </button>
              ),
            )
          ) : (
            <p className="nm-help">Nobody else in {leagueName} has a match around then yet.</p>
          )}
        </div>
        {failure ? <p className="nm-footer__line nm-footer__line--warn">{failure}</p> : null}
      </div>
    );
    footer = (
      <div className="nm-footer__pair">
        <button type="button" className="nm-btn nm-btn--quiet" onClick={onClose}>
          Done
        </button>
        <button type="button" className="nm-btn nm-btn--dark" onClick={() => go(`/matches/${created.matchId}`)}>
          View match
        </button>
      </div>
    );
  }

  const flowing = step === "when" || step === "where";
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
          {flowing ? (
            <button type="button" className="nm-icon-btn nm-icon-btn--plain" onClick={back} aria-label="Back">
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
          ) : null}
          <span className="inv-head__text">
            <h1 id="lo-title" className="inv-title">
              {TITLES[step]}
            </h1>
            <span className="inv-subline">
              {/* On When and Where, who it's with instead of the league (it wraps at phone width). */}
              League match · {flowing ? (pickedNames.length === 1 ? pickedNames[0] : `${pickedNames.length} players`) : leagueName}
            </span>
          </span>
          <button type="button" className="nm-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="nm-body">{body}</div>
        <div className="nm-footer">{footer}</div>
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
