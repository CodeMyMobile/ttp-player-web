import { useCallback, useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { EMPTY_CREATE_CONTEXT, getMatchCreateContext, type MatchCreateContext } from "../../api/matchCreate";
import { getPlayerPersonalDetails } from "../../api/playerProfile";
import { createMatch } from "../../play-dates/services/matches";
import { getStoredAuthToken } from "../../services/authToken";
import { playerLevelOf } from "../../utils/groupLessonLevelFit";
import { getStoredLocation } from "../../utils/userLocation";
import { ConfirmSheet } from "../matchDetails/ConfirmSheet";
import {
  FORMATS,
  blankDraft,
  buildCreatePayload,
  defaultPlayers,
  defaultTime,
  draftFromPlayAgain,
  draftTouched,
  formatOption,
  playAgainLabels,
  roundedLevel,
  stepsFor,
  togglePlace,
  type FormatKey,
  type MatchDraft,
  type PlaceChoice,
  type StepKey,
} from "./createMatchModel";
import { NEW_MATCH_SHEET_EVENT } from "./openNewMatchSheet";
import { StepWhen, WhenSummary, whenProblem } from "./StepWhen";
import { StepWhere } from "./StepWhere";
import { StepWho } from "./StepWho";
import { StepReview } from "./StepReview";
import { StepDone, type PostedMatch } from "./StepDone";
import { tipOverlayState } from "../tips/tipOverlay";
import { GroupPicker, StepInvite, useInviteGroups, type InviteGroup } from "./StepInvite";
import { addInvitees, inviteeKey, postLabel, rememberFailedText, forgetFailedText, type Invitee } from "./inviteModel";
import { sendInvites } from "../../play-dates/services/matches";
import { useAuth } from "../../context/AuthContext";
import { readViewerId } from "../../hooks/useHomeStatus";
import GroupDetailPage from "../../play-dates/pages/GroupDetailPage";
import "./NewMatchSheet.css";

const TITLES: Record<StepKey, string> = {
  what: "What are you playing?",
  when: "When?",
  where: "Where?",
  who: "Who can join?",
  invite: "Who are you inviting?",
  review: "Ready to post?",
};

const DISMISS_DRAG_PX = 110;

/** The keyboard's height on phones (visualViewport), so the footer stays above it. */
function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = typeof window !== "undefined" ? window.visualViewport : null;
    if (!viewport) return undefined;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)));
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return inset;
}

function useCreateContext() {
  const [context, setContext] = useState<MatchCreateContext | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getMatchCreateContext(getStoredLocation(), controller.signal).then(setContext, () => {
      if (!controller.signal.aborted) setContext(EMPTY_CREATE_CONTEXT);
    });
    return () => controller.abort();
  }, []);
  return context;
}

/** The signed-in user as stored at login, for their id when the auth context hasn't one yet. */
const storedUser = () => {
  try {
    return JSON.parse(window.localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};

/** The host's level on the half-point scale ("Around 4.5"), or null when they have none. */
function useHostLevel() {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    const token = getStoredAuthToken();
    if (!token) return undefined;
    const controller = new AbortController();
    getPlayerPersonalDetails({ token, signal: controller.signal })
      .then((details) => setLevel(roundedLevel(playerLevelOf(details))))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  return level;
}

/** Step 1: Play again (the last 1–2 hosted matches) or a format. Tapping moves on. */
function StepWhat({
  context,
  onPlayAgain,
  onFormat,
}: {
  context: MatchCreateContext | null;
  onPlayAgain: (index: number) => void;
  onFormat: (key: FormatKey) => void;
}) {
  const recent = (context?.play_again ?? []).slice(0, 2);
  return (
    <div className="nm-stack">
      {recent.length ? (
        <div className="nm-group">
          <p className="nm-group__label">Play again</p>
          {recent.map((match, index) => {
            const labels = playAgainLabels(match);
            return (
              <button key={match.id} type="button" className="nm-option" onClick={() => onPlayAgain(index)}>
                <span className="nm-option__badge nm-option__badge--again" aria-hidden="true">
                  <RotateCcw size={20} />
                </span>
                <span className="nm-option__text">
                  <span className="nm-option__title">{labels.title}</span>
                  <span className="nm-option__sub">{labels.detail}</span>
                </span>
                <ChevronRight className="nm-option__chevron" size={18} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="nm-group">
        {recent.length ? <p className="nm-group__label">Or start new</p> : null}
        {FORMATS.map((format) => (
          <button key={format.key} type="button" className="nm-option" onClick={() => onFormat(format.key)}>
            <span className="nm-option__badge" aria-hidden="true">
              {format.badge}
            </span>
            <span className="nm-option__text">
              <span className="nm-option__title">{format.label}</span>
              <span className="nm-option__sub">{format.sub}</span>
            </span>
            <ChevronRight className="nm-option__chevron" size={18} aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The New match bottom sheet (VITE_CREATE_V2): one question per step over the current page.
 * Grabber, back (from step 2), progress dots and close (asks first once something's entered);
 * steps slide sideways; swipe down dismisses; the footer stays above the keyboard.
 */
export function NewMatchSheet({ onClose }: { onClose: () => void }) {
  const [draft, setDraft] = useState<MatchDraft>(blankDraft);
  const [step, setStep] = useState<StepKey>("what");
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const [confirmClose, setConfirmClose] = useState(false);
  const [drag, setDrag] = useState(0);
  // Which time option the When step is editing.
  const [editingTime, setEditingTime] = useState(0);
  // Where: taps add place options (up to 3) rather than choosing one and moving on.
  const [pickingPlaces, setPickingPlaces] = useState(false);
  const dragStart = useRef<number | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const context = useCreateContext();
  const hostLevel = useHostLevel();
  const navigate = useNavigate();
  // Editing a step from Review: its Next comes back to Review.
  const [fromReview, setFromReview] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);
  // Set once the match is posted: the sheet shows "Match posted".
  const [posted, setPosted] = useState<PostedMatch | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const location = useLocation();
  // Private invites: the viewer (not invited), their groups, and the group being picked from.
  const { user } = useAuth() as { user?: unknown };
  const viewerId = readViewerId(user) ?? readViewerId(storedUser());
  const [groupsVersion, setGroupsVersion] = useState(0);
  const groups = useInviteGroups(groupsVersion);
  const [openGroup, setOpenGroup] = useState<InviteGroup | null>(null);
  const [groupPicked, setGroupPicked] = useState<Invitee[] | null>(null);
  const [groupMembers, setGroupMembers] = useState<Invitee[]>([]);
  const [newGroup, setNewGroup] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const keyboard = useKeyboardInset();

  const steps = stepsFor(draft);
  const index = Math.max(0, steps.indexOf(step));

  const requestClose = useCallback(() => {
    if (!posted && draftTouched(draft)) setConfirmClose(true);
    else onClose();
  }, [draft, onClose, posted]);

  const goTo = (next: StepKey) => {
    setDirection(steps.indexOf(next) < index ? "back" : "forward");
    setStep(next);
  };
  const goBack = () => {
    if (index > 0) goTo(steps[index - 1]);
  };
  /** The step after this one, or straight back to Review when editing from it. */
  const goNext = () => {
    if (fromReview) {
      setDirection("forward");
      setStep("review");
      return;
    }
    goTo(steps[index + 1]);
  };
  const editFromReview = (key: StepKey) => {
    setFromReview(true);
    setDirection("back");
    setStep(key);
  };
  /**
   * Sends the invites: players in one call, each text on its own so one bad number doesn't
   * stop the rest. A text that doesn't go is remembered on this device to send again.
   */
  const deliverInvites = async (matchId: number, invites: Invitee[]) => {
    const sent: Invitee[] = [];
    const failed: Invitee[] = [];
    const players = invites.filter((invitee) => invitee.kind === "player");
    if (players.length) {
      try {
        await sendInvites(matchId, { playerIds: players.map((invitee) => invitee.id), phoneNumbers: [] });
        sent.push(...players);
      } catch {
        failed.push(...players);
      }
    }
    for (const invitee of invites) {
      if (invitee.kind !== "phone") continue;
      try {
        await sendInvites(matchId, { playerIds: [], phoneNumbers: [{ phone: invitee.phone, firstName: invitee.firstName }] });
        sent.push(invitee);
        forgetFailedText(invitee.phone);
      } catch {
        failed.push(invitee);
        rememberFailedText(invitee.phone, invitee.firstName);
      }
    }
    return { sent, failed };
  };
  const retryInvites = async () => {
    if (!posted || retrying) return;
    setRetrying(true);
    const again = await deliverInvites(posted.id, posted.failed);
    setPosted({ ...posted, sent: [...posted.sent, ...again.sent], failed: again.failed });
    setRetrying(false);
  };

  const post = async () => {
    if (posting) return;
    setPosting(true);
    setPostError(null);
    try {
      const payload = buildCreatePayload(draft, hostLevel);
      const response = await createMatch(payload);
      // The API answers with the saved row; what was sent fills anything it leaves out.
      const match: Record<string, unknown> = { ...payload, ...((response?.match ?? {}) as Record<string, unknown>) };
      const id = Number(match.id ?? match.match_id);
      if (!Number.isFinite(id)) throw new Error("Match created but no id came back");
      const { sent, failed } = draft.type === "private" ? await deliverInvites(id, draft.invites) : { sent: [], failed: [] };
      setPosted({ id, match, shareUrl: response?.shareUrl ?? null, sent, failed });
      setDirection("forward");
      setPosting(false);
    } catch (error) {
      const code = (error as { data?: { error?: string } })?.data?.error;
      setPostError(
        code === "too_many_slot_options"
          ? "Up to 3 times and 3 places. Remove one and try again."
          : "Couldn't post the match. Check your connection and try again.",
      );
      setPosting(false);
    }
  };

  // "Match posted": focus its heading, which the dialog's live region announces.
  useEffect(() => {
    if (posted) titleRef.current?.focus();
  }, [posted]);

  /** Leaves the sheet for a page, then scrolls to a section on it once it's there. */
  const leaveTo = (path: string, options?: { state?: unknown; scrollTo?: string }) => {
    onClose();
    navigate(path, options?.state ? { state: options.state } : undefined);
    const target = options?.scrollTo;
    if (!target) return;
    let tries = 0;
    const look = () => {
      const element = document.getElementById(target);
      if (element) element.scrollIntoView({ behavior: "smooth", block: "start" });
      else if ((tries += 1) < 30) setTimeout(look, 150);
    };
    setTimeout(look, 150);
  };

  // Lock the page behind; Esc closes; focus starts in the sheet.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !confirmClose) requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmClose, requestClose]);

  const onTouchStart = (event: TouchEvent) => {
    dragStart.current = event.touches[0]?.clientY ?? null;
  };
  const onTouchMove = (event: TouchEvent) => {
    if (dragStart.current === null) return;
    setDrag(Math.max(0, (event.touches[0]?.clientY ?? 0) - dragStart.current));
  };
  const onTouchEnd = () => {
    const dismiss = drag > DISMISS_DRAG_PX;
    dragStart.current = null;
    setDrag(0);
    if (dismiss) requestClose();
  };

  const chooseFormat = (key: FormatKey) => {
    // Dingles and round robins start from the host's last one of that format, else 8.
    setDraft((current) => ({
      ...current,
      format: key,
      playerLimit: defaultPlayers(key, context?.player_limits),
      times: current.times.length ? current.times : [defaultTime(context?.usual_start ?? null)],
    }));
    setEditingTime(0);
    if (fromReview) {
      setDirection("forward");
      setStep("review");
    } else goTo("when");
  };
  const playAgain = (position: number) => {
    const match = context?.play_again[position];
    if (!match) return;
    const copied = draftFromPlayAgain(match);
    setDraft(copied);
    setPickingPlaces(copied.places.length > 1);
    setFromReview(true);
    setDirection("forward");
    setStep("review");
  };

  let body: ReactNode;
  let footer: ReactNode = null;
  if (posted) {
    body = (
      <StepDone
        posted={posted}
        draft={draft}
        hostLevel={hostLevel}
        context={context}
        onInvite={() => leaveTo(`/matches/${posted.id}`, { scrollTo: "match-fill" })}
        onTip={(tip) => leaveTo(`/tips/${tip.slug}`, { state: tipOverlayState(location) })}
        onPointsHelp={() => leaveTo("/points#how-to-earn")}
        onRetry={() => void retryInvites()}
        retrying={retrying}
      />
    );
    footer = (
      <div className="nm-footer__pair">
        <button type="button" className="nm-btn nm-btn--quiet" onClick={onClose}>
          Done
        </button>
        <button type="button" className="nm-btn nm-btn--dark" onClick={() => leaveTo(`/matches/${posted.id}`)}>
          View match
        </button>
      </div>
    );
  } else if (step === "what") {
    body = <StepWhat context={context} onPlayAgain={playAgain} onFormat={chooseFormat} />;
    footer = <p className="nm-footer__hint">Tap one to continue</p>;
  } else if (step === "when") {
    const problem = whenProblem(draft.times);
    body = (
      <StepWhen
        draft={draft}
        editing={Math.min(editingTime, Math.max(0, draft.times.length - 1))}
        onEditing={setEditingTime}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      />
    );
    footer = (
      <>
        {problem && draft.times.length ? <p className="nm-footer__line nm-footer__line--warn">{problem}</p> : <WhenSummary draft={draft} />}
        <button type="button" className="nm-btn nm-btn--primary" disabled={Boolean(problem)} onClick={goNext}>
          {fromReview ? "Done" : draft.times.length > 1 ? `Next · ${draft.times.length} time options` : "Next"}
        </button>
      </>
    );
  } else if (step === "where") {
    const picking = pickingPlaces || draft.places.length > 1;
    const pick = (place: PlaceChoice) => {
      if (picking) {
        setDraft((current) => ({ ...current, places: togglePlace(current.places, place) }));
        return;
      }
      setDraft((current) => ({ ...current, places: [place] }));
      goNext();
    };
    body = <StepWhere context={context} places={draft.places} picking={picking} onPicking={setPickingPlaces} onPick={pick} />;
    footer =
      picking || draft.places.length ? (
        <button type="button" className="nm-btn nm-btn--primary" disabled={!draft.places.length} onClick={goNext}>
          {fromReview ? "Done" : draft.places.length > 1 ? `Next · ${draft.places.length} place options` : "Next"}
        </button>
      ) : (
        <p className="nm-footer__hint">Tap a court to continue</p>
      );
  } else if (step === "who") {
    body = <StepWho draft={draft} hostLevel={hostLevel} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} />;
    footer = (
      <button
        type="button"
        className="nm-btn nm-btn--primary"
        onClick={() => {
          // Going private from Review still asks who to invite.
          if (fromReview && draft.type === "private") goTo("invite");
          else goNext();
        }}
      >
        {fromReview && draft.type === "open" ? "Done" : "Next"}
      </button>
    );
  } else if (step === "review") {
    body = (
      <StepReview
        draft={draft}
        hostLevel={hostLevel}
        context={context}
        onEdit={editFromReview}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
      />
    );
    footer = (
      <>
        {postError ? (
          <p className="nm-footer__line nm-footer__line--warn" role="alert">
            {postError}
          </p>
        ) : null}
        <button type="button" className="nm-btn nm-btn--primary" disabled={posting} onClick={post}>
          {posting ? "Posting…" : postLabel(draft.type === "private" ? draft.invites.length : 0)}
        </button>
      </>
    );
  } else if (openGroup) {
    // "Pick from your group".
    const fresh = (groupPicked ?? []).filter((invitee) => !draft.invites.some((row) => inviteeKey(row) === inviteeKey(invitee)));
    body = (
      <GroupPicker
        group={openGroup}
        invites={draft.invites}
        playerLimit={draft.playerLimit}
        viewerId={viewerId}
        picked={groupPicked}
        onPicked={(picked, members) => {
          setGroupPicked(picked);
          setGroupMembers(members);
        }}
      />
    );
    footer = (
      <button
        type="button"
        className="nm-btn nm-btn--primary"
        disabled={!fresh.length}
        onClick={() => {
          setDraft((current) => ({ ...current, invites: addInvitees(current.invites, fresh) }));
          setOpenGroup(null);
          setGroupPicked(null);
          setDirection("back");
        }}
      >
        {fresh.length ? `Add ${fresh.length} from this group` : groupMembers.length ? "Everyone here is already invited" : "Add"}
      </button>
    );
  } else {
    // "Who are you inviting?" (private).
    const count = draft.invites.length;
    body = (
      <StepInvite
        invites={draft.invites}
        formatLabel={formatOption(draft.format)?.label ?? "Match"}
        playerLimit={draft.playerLimit}
        viewerId={viewerId}
        groups={groups}
        onUpdate={(update) => setDraft((current) => ({ ...current, invites: update(current.invites) }))}
        onOpenGroup={(group) => {
          setGroupPicked(null);
          setGroupMembers([]);
          setDirection("forward");
          setOpenGroup(group);
        }}
        onNewGroup={() => setNewGroup(true)}
      />
    );
    footer = (
      <>
        <button type="button" className="nm-btn nm-btn--primary" disabled={!count} onClick={goNext}>
          {count ? `Next · invite ${count}` : "Next"}
        </button>
        <button
          type="button"
          className="nm-btn nm-btn--text"
          onClick={() => {
            setDraft((current) => ({ ...current, invites: [] }));
            goNext();
          }}
        >
          Skip, invite later
        </button>
      </>
    );
  }

  return (
    <div className="nm-root" role="presentation">
      <div className="nm-backdrop" aria-hidden="true" onClick={requestClose} />
      <section
        ref={panelRef}
        className="nm-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={posted ? "Match posted" : `New match, step ${index + 1} of ${steps.length}`}
        tabIndex={-1}
        style={{
          transform: drag ? `translateY(${drag}px)` : undefined,
          bottom: keyboard || undefined,
          maxHeight: keyboard ? `calc(92dvh - ${keyboard}px)` : undefined,
        }}
      >
        <div className="nm-drag" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          <div className="nm-grabber" aria-hidden="true" />
          <div className="nm-head">
            {(index > 0 || openGroup) && !posted ? (
              <button
                type="button"
                className="nm-icon-btn nm-icon-btn--plain"
                onClick={() => {
                  if (openGroup) {
                    setOpenGroup(null);
                    setDirection("back");
                  } else goBack();
                }}
                aria-label="Back"
              >
                <ChevronLeft size={22} aria-hidden="true" />
              </button>
            ) : (
              <span className="nm-head__spacer" />
            )}
            <span className="nm-dots" aria-hidden="true">
              {posted
                ? [...steps, "done"].map((key, position) => (
                    <span key={key} className={`nm-dot${position === steps.length ? " nm-dot--on" : " nm-dot--on-done"}`} />
                  ))
                : steps.map((key, position) => (
                    <span key={key} className={`nm-dot${position === index ? " nm-dot--on" : position < index ? " nm-dot--done" : ""}`} />
                  ))}
            </span>
            <button type="button" className="nm-icon-btn" onClick={requestClose} aria-label="Close">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div aria-live="polite">
          <h1 ref={titleRef} tabIndex={-1} className={`nm-title${posted ? " nm-title--center" : ""}`}>
            {posted ? "Match posted" : openGroup && step === "invite" ? "Pick from your group" : TITLES[step]}
          </h1>
        </div>
        <div key={posted ? "done" : openGroup && step === "invite" ? "group" : step} className={`nm-body nm-body--${direction}`}>
          {body}
        </div>
        {footer ? <div className="nm-footer">{footer}</div> : null}
        {newGroup ? (
          // A new group, then straight back with its members invited.
          <div className="nm-overlay">
            <GroupDetailPage
              groupId="new"
              backLabel="Back to your match"
              initialMembers={draft.invites.filter((invitee) => invitee.kind === "player").map((invitee) => ({ id: invitee.id, user_id: invitee.id, full_name: invitee.kind === "player" ? invitee.name : "" }))}
              onBack={() => setNewGroup(false)}
              onSaved={(saved: { members?: Record<string, unknown>[] } | undefined) => {
                setNewGroup(false);
                setGroupsVersion((version) => version + 1);
                const members = (saved?.members ?? [])
                  .map((row) => ({ id: Number(row.player_id ?? row.user_id ?? row.id), name: String(row.full_name ?? row.name ?? "Player") }))
                  .filter((row) => Number.isFinite(row.id) && row.id !== viewerId)
                  .map((row) => ({ kind: "player" as const, id: row.id, name: row.name, avatarUrl: null, ntrp: null }));
                if (members.length) setDraft((current) => ({ ...current, invites: addInvitees(current.invites, members) }));
              }}
            />
          </div>
        ) : null}
      </section>
      {confirmClose ? (
        <ConfirmSheet
          title="Discard this match?"
          body="What you've entered so far won't be saved."
          confirmLabel="Discard"
          keepLabel="Keep editing"
          onConfirm={onClose}
          onClose={() => setConfirmClose(false)}
        />
      ) : null}
    </div>
  );
}

/** Mounted once in App: opens the sheet on openNewMatchSheet(), and gives focus back on close. */
export function NewMatchSheetRoot() {
  const [open, setOpen] = useState(false);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const show = () => {
      opener.current = document.activeElement;
      setOpen(true);
    };
    window.addEventListener(NEW_MATCH_SHEET_EVENT, show);
    return () => window.removeEventListener(NEW_MATCH_SHEET_EVENT, show);
  }, []);
  if (!open) return null;
  return (
    <NewMatchSheet
      onClose={() => {
        setOpen(false);
        const element = opener.current;
        if (element instanceof HTMLElement && element.isConnected) setTimeout(() => element.focus(), 0);
      }}
    />
  );
}

export default NewMatchSheetRoot;
