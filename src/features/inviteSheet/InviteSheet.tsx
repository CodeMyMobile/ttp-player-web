import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { Check, ChevronLeft, MessageSquare, MoreHorizontal, Search, X } from "lucide-react";

import { Avatar } from "../../components/Avatar";
import { useAuth } from "../../context/AuthContext";
import { readViewerId } from "../../hooks/useHomeStatus";
import GroupDetailPage from "../../play-dates/pages/GroupDetailPage";
import {
  addMatchParticipant,
  getMatch,
  listMatchConnections,
  listMatchNotifications,
  listRecommendedPlayers,
  notifyMatchPlayers,
  searchPlayers,
  sendInvites,
  updateMatch,
} from "../../play-dates/services/matches";
import { getMatchGroup } from "../../play-dates/services/matchGroups";
import { describeGroupNotifyResult } from "../../play-dates/utils/groupNotify";
import { ConfirmSheet } from "../matchDetails/ConfirmSheet";
import { shortReasons } from "../matchDetails/fillModel";
import { levelText } from "../createMatch/createMatchModel";
import {
  addInvitees,
  forgetFailedText,
  formatPhone,
  inviteeKey,
  inviteeLabel,
  looksLikePhone,
  normalizePhone,
  rememberFailedText,
  toggleInvitee,
  type Invitee,
} from "../createMatch/inviteModel";
import { useKeyboardInset } from "../createMatch/NewMatchSheet";
import { GroupPicker, asPlayer, useInviteGroups, type InviteGroup } from "../createMatch/StepInvite";
import {
  bundleOf,
  excludedIds,
  matchLine,
  overSpotsLine,
  sendLabel,
  sentToast,
  spotsLeftLabel,
  spotsLeftOf,
  type MatchBundle,
  NOTIFY_LIMIT,
  groupOptionLine,
  groupRecipients,
  notifyPreview,
  textLabel,
} from "./inviteSheetModel";
import { INVITE_SHEET_EVENT, announceInviteSheetDone } from "./openInviteSheet";
import "../createMatch/NewMatchSheet.css";
import "./InviteSheet.css";

type Row = Record<string, unknown>;
type Player = Invitee & { kind: "player" };

const DISMISS_DRAG_PX = 110;

/** The signed-in user as stored at login, for their id when the auth context hasn't one yet. */
const storedUser = () => {
  try {
    return JSON.parse(window.localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};

const levelDetail = (invitee: Player) => (invitee.ntrp ? levelText(invitee.ntrp) : null);

/**
 * A person to tick, with "Add without asking" behind ••• for people the host has played or
 * hit with (the API only lets a host add those).
 */
function InvitePerson({
  invitee,
  detail,
  picked,
  onToggle,
  canAdd,
  menuOpen,
  onMenu,
  onAdd,
  adding,
}: {
  invitee: Player;
  detail: string | null;
  picked: boolean;
  onToggle: () => void;
  canAdd: boolean;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onAdd: () => void;
  adding: boolean;
}) {
  return (
    <div className="inv-person">
      <button type="button" role="checkbox" aria-checked={picked} className="inv-person__main" onClick={onToggle}>
        <Avatar name={invitee.name} src={invitee.avatarUrl} id={invitee.id} size={40} decorative />
        <span className="nm-option__text">
          <span className="nm-person__name">{invitee.name}</span>
          {detail ? <span className="nm-option__sub">{detail}</span> : null}
        </span>
        <span className={`inv-tick${picked ? " inv-tick--on" : ""}`} aria-hidden="true">
          {picked ? <Check size={13} strokeWidth={3.5} /> : null}
        </span>
      </button>
      {canAdd ? (
        <button
          type="button"
          className="inv-person__more"
          aria-label={`More for ${invitee.name}`}
          aria-expanded={menuOpen}
          onClick={() => onMenu(!menuOpen)}
        >
          <MoreHorizontal size={18} aria-hidden="true" />
        </button>
      ) : (
        <span className="inv-person__spacer" aria-hidden="true" />
      )}
      {menuOpen ? (
        <div className="inv-menu" role="menu">
          <button type="button" role="menuitem" className="inv-menu__item" disabled={adding} onClick={onAdd}>
            <span className="nm-person__name">{adding ? "Adding…" : "Add without asking"}</span>
            <span className="nm-option__sub">You've played together, so they go straight in.</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * "Invite players" for a posted match (docs/Invite1): search names or numbers, picked people
 * as chips, the host's groups, and suggestions for this match; "Send {n} invites".
 */
export function InviteSheet({ matchId, onClose }: { matchId: number; onClose: () => void }) {
  const [bundle, setBundle] = useState<MatchBundle | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [suggested, setSuggested] = useState<{ invitee: Player; reasons: string | null }[] | null>(null);
  const [addable, setAddable] = useState<Set<number>>(() => new Set());
  const [picked, setPicked] = useState<Invitee[]>([]);
  const [query, setQuery] = useState("");
  const [firstName, setFirstName] = useState("");
  const [results, setResults] = useState<Player[] | null>(null);
  const [openGroup, setOpenGroup] = useState<InviteGroup | null>(null);
  const [groupPicked, setGroupPicked] = useState<Invitee[] | null>(null);
  const [groupMembers, setGroupMembers] = useState<Invitee[]>([]);
  const [newGroup, setNewGroup] = useState(false);
  const [groupsVersion, setGroupsVersion] = useState(0);
  const groups = useInviteGroups(groupsVersion);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  // People added without asking while the sheet is open: they're in now.
  const [added, setAdded] = useState<Set<number>>(() => new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  // "Text a group" (open matches only: the API's heads-up is for open matches).
  const [tab, setTab] = useState<"invite" | "text">("invite");
  const [memberIds, setMemberIds] = useState<Record<number, number[] | "error">>({});
  const [texted, setTexted] = useState<Set<number> | null>(null);
  const [textGroup, setTextGroup] = useState<number | null>(null);
  const [texting, setTexting] = useState(false);
  const [textError, setTextError] = useState<string | null>(null);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const keyboard = useKeyboardInset();
  const { user } = useAuth() as { user?: unknown };
  const viewerId = readViewerId(user) ?? readViewerId(storedUser());

  useEffect(() => {
    let cancelled = false;
    getMatch(matchId)
      .then((data: unknown) => {
        if (cancelled) return;
        const next = bundleOf(data);
        if (next) setBundle(next);
        else setLoadError(true);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    listRecommendedPlayers(matchId)
      .then((data: { players?: Row[] }) => {
        if (cancelled) return;
        setSuggested(
          (data?.players ?? [])
            .map((row) => ({ invitee: asPlayer(row), reasons: shortReasons(row.reasons) }))
            .filter((row): row is { invitee: Player; reasons: string | null } => row.invitee !== null),
        );
      })
      .catch(() => {
        if (!cancelled) setSuggested([]);
      });
    listMatchConnections(matchId)
      .then((data: { connections?: Row[] }) => {
        if (cancelled) return;
        setAddable(new Set((data?.connections ?? []).filter((row) => !row.in_match).map((row) => Number(row.id)).filter((id) => id > 0)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const excluded = useMemo(() => {
    const ids = bundle ? excludedIds(bundle) : new Set<number>();
    if (viewerId) ids.add(viewerId);
    added.forEach((id) => ids.add(id));
    return ids;
  }, [added, bundle, viewerId]);
  const spots = bundle ? (spotsLeftOf(bundle) ?? 0) - added.size : 0;
  const canText = Boolean(bundle) && String(bundle?.match.match_type ?? "").toLowerCase() === "open";

  // Text a group: who's already been texted, and each group's members, once the tab opens.
  useEffect(() => {
    if (tab !== "text" || texted) return undefined;
    let cancelled = false;
    listMatchNotifications(matchId)
      .then((data: { notifications?: Row[] }) => {
        if (!cancelled) setTexted(new Set((data?.notifications ?? []).map((row) => Number(row.player_id)).filter((id) => id > 0)));
      })
      .catch(() => {
        if (!cancelled) setTexted(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, [matchId, tab, texted]);
  useEffect(() => {
    if (tab !== "text" || !groups) return undefined;
    let cancelled = false;
    for (const group of groups) {
      if (memberIds[group.id]) continue;
      getMatchGroup(group.id)
        .then((data: Row) => {
          if (cancelled) return;
          const source = (data?.group && typeof data.group === "object" ? (data.group as Row) : data) ?? {};
          const rows = (Array.isArray(source.members) ? source.members : Array.isArray(data?.members) ? data.members : []) as Row[];
          const ids = rows.map(asPlayer).filter((row): row is Player => row !== null).map((row) => row.id);
          setMemberIds((current) => ({ ...current, [group.id]: ids }));
        })
        .catch(() => {
          if (!cancelled) setMemberIds((current) => ({ ...current, [group.id]: "error" }));
        });
    }
    return () => {
      cancelled = true;
    };
    // Each group once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, tab]);

  const phoneMode = looksLikePhone(query);
  const phone = phoneMode ? normalizePhone(query) : "";
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResults(null);
      return undefined;
    }
    let cancelled = false;
    const handle = setTimeout(() => {
      searchPlayers({ search: phoneMode ? text.replace(/\D/g, "") : text, page: 1, perPage: 8 })
        .then((data: { players?: Row[] }) => {
          if (!cancelled) setResults((data?.players ?? []).map(asPlayer).filter((row): row is Player => row !== null));
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, phoneMode]);

  const isPicked = (invitee: Invitee) => picked.some((row) => inviteeKey(row) === inviteeKey(invitee));
  const toggle = (invitee: Invitee) => setPicked((current) => toggleInvitee(current, invitee));
  const addText = () => {
    const name = firstName.trim();
    if (!phone || !name) return;
    setPicked((current) => addInvitees(current, [{ kind: "phone", phone, firstName: name }]));
    setQuery("");
    setFirstName("");
  };

  const requestClose = useCallback(() => {
    if (picked.length && !sending) setConfirmClose(true);
    else onClose();
  }, [onClose, picked.length, sending]);

  // Lock the page behind; Esc closes (or steps back from a group); focus starts in the sheet.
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
      if (event.key !== "Escape" || confirmClose || newGroup) return;
      if (menuFor !== null) setMenuFor(null);
      else if (openGroup) setOpenGroup(null);
      else requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmClose, menuFor, newGroup, openGroup, requestClose]);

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

  /** Puts someone the host has played with straight into the match. */
  const addWithoutAsking = async (invitee: Player) => {
    setAdding(true);
    try {
      await addMatchParticipant(matchId, invitee.id);
      setAdded((current) => new Set(current).add(invitee.id));
      setPicked((current) => current.filter((row) => !(row.kind === "player" && row.id === invitee.id)));
      setMenuFor(null);
      setNotice(`${inviteeLabel(invitee)} is in the match.`);
      announceInviteSheetDone({ matchId, message: null });
    } catch (error) {
      const failure = error as { response?: { data?: { error?: string } }; data?: { error?: string } } | null;
      const code = String(failure?.response?.data?.error ?? failure?.data?.error ?? "").trim().toLowerCase();
      setNotice(
        code === "match_full"
          ? "The match is full, so they can't be added."
          : code === "not_connected"
            ? `You can only add people you've played with. Invite ${inviteeLabel(invitee)} instead.`
            : `${inviteeLabel(invitee)} couldn't be added. Try again, or invite them.`,
      );
      setMenuFor(null);
    } finally {
      setAdding(false);
    }
  };

  /**
   * Players in one call, each text on its own so one bad number doesn't stop the rest. A draft
   * is posted first (the old invite page did the same). Texts that don't go stay picked.
   */
  const send = async () => {
    if (!picked.length || sending || !bundle) return;
    setSending(true);
    setSendError(null);
    try {
      if (String(bundle.match.status ?? "") === "draft") await updateMatch(matchId, { status: "upcoming" });
    } catch {
      setSending(false);
      setSendError("The match couldn't be posted, so no invites went. Try again.");
      return;
    }
    const failed: Invitee[] = [];
    let sent = 0;
    const players = picked.filter((row): row is Player => row.kind === "player");
    if (players.length) {
      try {
        await sendInvites(matchId, { playerIds: players.map((row) => row.id), phoneNumbers: [] });
        sent += players.length;
      } catch {
        failed.push(...players);
      }
    }
    for (const row of picked) {
      if (row.kind !== "phone") continue;
      try {
        await sendInvites(matchId, { playerIds: [], phoneNumbers: [{ phone: row.phone, firstName: row.firstName }] });
        forgetFailedText(row.phone);
        sent += 1;
      } catch {
        rememberFailedText(row.phone, row.firstName);
        failed.push(row);
      }
    }
    setSending(false);
    if (!failed.length) {
      announceInviteSheetDone({ matchId, message: sentToast(sent) });
      onClose();
      return;
    }
    if (sent) announceInviteSheetDone({ matchId, message: sentToast(sent) });
    setPicked(failed);
    const names = failed.map((row) => (row.kind === "phone" ? `${row.firstName} · ${formatPhone(row.phone)}` : inviteeLabel(row)));
    setSendError(`${sent ? `${sent} sent. ` : ""}Couldn't invite ${names.join(", ")}. Check ${failed.length === 1 ? "it" : "them"} and send again.`);
  };

  const textCounts = (groupId: number) => {
    const ids = memberIds[groupId];
    return bundle && texted && Array.isArray(ids) ? groupRecipients(ids, bundle, texted) : null;
  };
  const textSlots = Math.max(0, NOTIFY_LIMIT - (texted?.size ?? 0));
  const chosenCounts = textGroup !== null ? textCounts(textGroup) : null;
  const textIds = chosenCounts ? chosenCounts.ids.slice(0, textSlots) : [];
  const hostFirstName = (() => {
    const host = bundle?.participants.find((row) => /host/i.test(String(row.status ?? "")));
    const name = String(host?.full_name ?? (host?.profile as Row | undefined)?.full_name ?? (user as Row | undefined)?.name ?? "").trim();
    return name ? name.split(/\s+/)[0] : null;
  })();

  /** POST /matches/:id/notify with the group's people (not the group: see groupRecipients). */
  const sendText = async () => {
    if (!textIds.length || texting) return;
    setTexting(true);
    setTextError(null);
    try {
      const result = await notifyMatchPlayers(matchId, { playerIds: textIds });
      const described = describeGroupNotifyResult(result);
      announceInviteSheetDone({ matchId, message: described.ok ? `${described.text}. The first to join gets the spot.` : described.text });
      onClose();
    } catch (error) {
      const code = String((error as { data?: { error?: string } })?.data?.error ?? (error as Error)?.message ?? "").toLowerCase();
      setTextError(
        code.includes("notification_limit")
          ? `This match has had its ${NOTIFY_LIMIT} heads-up texts.`
          : code.includes("open_matches_only")
            ? "Heads-up texts are for open matches. Invite people instead."
            : code.includes("no players")
              ? "Everyone in that group is already in the match."
              : "The texts didn't send. Try again.",
      );
      setTexting(false);
    }
  };

  const picks = picked.length;
  const overLine = overSpotsLine(picks, Math.max(0, spots));
  const freshSuggested = (suggested ?? []).filter(({ invitee }) => !excluded.has(invitee.id));
  const freshResults = (results ?? []).filter((invitee) => !excluded.has(invitee.id));

  const person = (invitee: Player, detail: string | null) => (
    <InvitePerson
      key={invitee.id}
      invitee={invitee}
      detail={detail}
      picked={isPicked(invitee)}
      onToggle={() => toggle(invitee)}
      canAdd={addable.has(invitee.id) && spots > 0}
      menuOpen={menuFor === invitee.id}
      onMenu={(open) => setMenuFor(open ? invitee.id : null)}
      onAdd={() => void addWithoutAsking(invitee)}
      adding={adding}
    />
  );

  let body;
  let footer = null;
  if (loadError) {
    body = <p className="nm-help">This match couldn't be loaded. Close this and try again.</p>;
  } else if (!bundle) {
    body = <p className="nm-help">Loading…</p>;
  } else if (openGroup) {
    const fresh = (groupPicked ?? []).filter((row) => !isPicked(row));
    body = (
      <GroupPicker
        group={openGroup}
        invites={picked}
        playerLimit={Math.max(0, spots) + 1}
        viewerId={viewerId}
        picked={groupPicked}
        exclude={excluded}
        onPicked={(next, members) => {
          setGroupPicked(next);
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
          setPicked((current) => addInvitees(current, fresh));
          setOpenGroup(null);
          setGroupPicked(null);
        }}
      >
        {fresh.length ? `Add ${fresh.length} from this group` : groupMembers.length ? "Everyone here is already picked" : "Everyone here is already in or invited"}
      </button>
    );
  } else if (tab === "text" && canText) {
    body = (
      <div className="nm-when">
        <p className="inv-lead">Send a heads-up text with the match link. It doesn't hold a spot: the first to join gets it.</p>
        <div className="nm-group" role="radiogroup" aria-labelledby="inv-who">
          <div className="nm-group__head">
            <p id="inv-who" className="nm-group__label">
              Who should get it?
            </p>
            <button type="button" className="nm-link" onClick={() => setNewGroup(true)}>
              New group
            </button>
          </div>
          {groups === null ? <p className="nm-help">Loading your groups…</p> : null}
          {groups?.length === 0 ? <p className="nm-help">No groups yet. Make one for the people you play with most.</p> : null}
          {groups?.map((group) => {
            const counts = textCounts(group.id);
            const failed = memberIds[group.id] === "error";
            const on = textGroup === group.id;
            return (
              <button
                key={group.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`inv-radio${on ? " inv-radio--on" : ""}`}
                disabled={failed}
                onClick={() => setTextGroup(group.id)}
              >
                <span className="nm-option__text">
                  <span className="nm-person__name">{group.name}</span>
                  <span className="nm-option__sub">
                    {failed ? "Couldn't load this group" : counts ? groupOptionLine(counts) : `${group.count} player${group.count === 1 ? "" : "s"}`}
                  </span>
                </span>
                <span className={`inv-radio__dot${on ? " inv-radio__dot--on" : ""}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        {bundle ? (
          <div className="nm-group">
            <p className="nm-group__label">Message</p>
            <p className="inv-message">{notifyPreview(bundle.match, hostFirstName, `${window.location.host}/#/m/…`)}</p>
            <p className="nm-help">People who already said no to this match won't get it.</p>
            {chosenCounts && chosenCounts.ids.length > textSlots ? (
              <p className="nm-help">
                A match can have {NOTIFY_LIMIT} heads-up texts, so {textSlots === 0 ? "no more can go." : `only ${textSlots} more can go.`}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    );
    footer = (
      <>
        {textError ? (
          <p className="nm-footer__line nm-footer__line--warn" role="alert">
            {textError}
          </p>
        ) : null}
        <button type="button" className="nm-btn nm-btn--primary" disabled={!textIds.length || texting} onClick={() => void sendText()}>
          {texting ? "Sending…" : textGroup === null ? "Pick a group" : chosenCounts ? textLabel(textIds.length) : "Counting…"}
        </button>
      </>
    );
  } else {
    body = (
      <div className="nm-when">
        <label className="nm-search">
          <Search size={18} className="nm-search__icon" aria-hidden="true" />
          <input
            className="nm-search__input"
            type="search"
            autoComplete="off"
            placeholder="Name or mobile number"
            aria-label="Name or mobile number"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <button type="button" className="nm-search__clear" aria-label="Clear" onClick={() => setQuery("")}>
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </label>

        {picked.length ? (
          <div className="inv-chips">
            {picked.map((invitee) => {
              const label = inviteeLabel(invitee);
              return (
                <span key={inviteeKey(invitee)} className="inv-chip">
                  {label}
                  <button type="button" className="inv-chip__remove" aria-label={`Remove ${label}`} onClick={() => toggle(invitee)}>
                    <X size={12} strokeWidth={3} aria-hidden="true" />
                  </button>
                </span>
              );
            })}
          </div>
        ) : null}
        {overLine ? <p className="inv-note">{overLine}</p> : null}
        {notice ? (
          <p className="inv-note inv-note--done" role="status">
            {notice}
          </p>
        ) : null}

        {phoneMode ? (
          <>
            {phone ? (
              <div className="nm-newnum">
                <p className="nm-newnum__title">
                  <MessageSquare size={16} aria-hidden="true" /> Not on The Tennis Plan yet
                </p>
                <p className="nm-help">We'll text them a link to join. No app needed.</p>
                <label className="nm-range__field">
                  <span>Their first name</span>
                  <input
                    className="nm-input"
                    value={firstName}
                    autoComplete="off"
                    onChange={(event) => setFirstName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") addText();
                    }}
                  />
                </label>
                <button type="button" className="nm-btn nm-btn--primary nm-btn--small" disabled={!firstName.trim()} onClick={addText}>
                  {firstName.trim() ? `Add ${firstName.trim()} · ${formatPhone(phone)}` : "Add"}
                </button>
              </div>
            ) : (
              <p className="nm-help">Keep typing: a mobile number has 10 digits.</p>
            )}
            {freshResults.length ? (
              <div className="nm-group">
                <p className="nm-group__label">On The Tennis Plan</p>
                {freshResults.map((invitee) => person(invitee, levelDetail(invitee)))}
              </div>
            ) : null}
          </>
        ) : query.trim().length >= 2 ? (
          <div className="nm-group">
            <p className="nm-group__label">Players</p>
            {results === null ? <p className="nm-help">Looking…</p> : null}
            {results?.length === 0 ? <p className="nm-help">No players found. Try a mobile number to text them.</p> : null}
            {results?.length && !freshResults.length ? <p className="nm-help">Everyone found is already in or invited.</p> : null}
            {freshResults.map((invitee) => person(invitee, levelDetail(invitee)))}
          </div>
        ) : (
          <>
            <div className="nm-group">
              <div className="nm-group__head">
                <p className="nm-group__label">Your groups</p>
                <button type="button" className="nm-link" onClick={() => setNewGroup(true)}>
                  New group
                </button>
              </div>
              {groups === null ? <p className="nm-help">Loading your groups…</p> : null}
              {groups?.length === 0 ? <p className="nm-help">No groups yet. Make one for the people you play with most.</p> : null}
              {groups?.length ? (
                <div className="inv-groups">
                  {groups.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      className="inv-groupcard"
                      onClick={() => {
                        setGroupPicked(null);
                        setGroupMembers([]);
                        setOpenGroup(group);
                      }}
                    >
                      <span className="nm-groupcard__name">{group.name}</span>
                      <span className="nm-option__sub">
                        {group.count} player{group.count === 1 ? "" : "s"}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="nm-group">
              <p className="nm-group__label">Suggested for this match</p>
              {suggested === null ? <p className="nm-help">Finding players…</p> : null}
              {suggested && !freshSuggested.length ? <p className="nm-help">No suggestions right now. Search for someone, or pick from a group.</p> : null}
              {freshSuggested.map(({ invitee, reasons }) => person(invitee, reasons ?? levelDetail(invitee)))}
            </div>
          </>
        )}
      </div>
    );
    footer = (
      <>
        {sendError ? (
          <p className="nm-footer__line nm-footer__line--warn" role="alert">
            {sendError}
          </p>
        ) : null}
        <button type="button" className="nm-btn nm-btn--primary" disabled={!picks || sending} onClick={() => void send()}>
          {sending ? "Sending…" : sendLabel(picks)}
        </button>
      </>
    );
  }

  return (
    <div className="nm-root" role="presentation">
      <div className="nm-backdrop" aria-hidden="true" onClick={requestClose} />
      <section
        ref={panelRef}
        className="nm-sheet inv-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inv-title"
        tabIndex={-1}
        style={{
          transform: drag ? `translateY(${drag}px)` : undefined,
          bottom: keyboard || undefined,
          maxHeight: keyboard ? `calc(92dvh - ${keyboard}px)` : undefined,
        }}
      >
        <div className="nm-drag" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
          <div className="nm-grabber" aria-hidden="true" />
        </div>
        <div className="inv-head">
          {openGroup ? (
            <button type="button" className="nm-icon-btn nm-icon-btn--plain" onClick={() => setOpenGroup(null)} aria-label="Back">
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
          ) : null}
          <span className="inv-head__text">
            <h1 id="inv-title" className="inv-title">
              {openGroup ? "Pick from your group" : "Invite players"}
            </h1>
            {bundle ? (
              <span className="inv-subline">
                {matchLine(bundle.match)} · <strong className="inv-subline__spots">{spotsLeftLabel(spots)}</strong>
              </span>
            ) : null}
          </span>
          <button type="button" className="nm-icon-btn" onClick={requestClose} aria-label="Close">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {canText && !openGroup ? (
          <div className="inv-tabs" role="tablist" aria-label="How to invite">
            {(["invite", "text"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`inv-tab${tab === key ? " inv-tab--on" : ""}`}
                onClick={() => setTab(key)}
              >
                {key === "invite" ? "Invite players" : "Text a group"}
              </button>
            ))}
          </div>
        ) : null}
        <div key={openGroup ? `group-${openGroup.id}` : tab} className="nm-body">
          {body}
        </div>
        {footer ? <div className="nm-footer">{footer}</div> : null}
        {newGroup ? (
          // A new group, then straight back with its members picked.
          <div className="nm-overlay">
            <GroupDetailPage
              groupId="new"
              backLabel="Back to your match"
              initialMembers={picked.filter((row): row is Player => row.kind === "player").map((row) => ({ id: row.id, user_id: row.id, full_name: row.name }))}
              onBack={() => setNewGroup(false)}
              onSaved={(saved: { id?: unknown; members?: Row[] } | undefined) => {
                setNewGroup(false);
                setGroupsVersion((version) => version + 1);
                // On Text a group, the new group is the one to text.
                if (tab === "text") {
                  const id = Number(saved?.id);
                  if (Number.isInteger(id) && id > 0) setTextGroup(id);
                  return;
                }
                const members = (saved?.members ?? [])
                  .map((row) => ({ id: Number(row.player_id ?? row.user_id ?? row.id), name: String(row.full_name ?? row.name ?? "Player") }))
                  .filter((row) => Number.isFinite(row.id) && row.id > 0 && !excluded.has(row.id))
                  .map((row) => ({ kind: "player" as const, id: row.id, name: row.name, avatarUrl: null, ntrp: null }));
                if (members.length) setPicked((current) => addInvitees(current, members));
              }}
            />
          </div>
        ) : null}
      </section>
      {confirmClose ? (
        <ConfirmSheet
          title="Discard these invites?"
          body={`The ${picks === 1 ? "person" : `${picks} people`} you picked won't be invited.`}
          confirmLabel="Discard"
          keepLabel="Keep picking"
          onConfirm={() => {
            setConfirmClose(false);
            onClose();
          }}
          onClose={() => setConfirmClose(false)}
        />
      ) : null}
    </div>
  );
}

/** Mounted once in App: opens the sheet on openInviteSheet(id), and gives focus back on close. */
export function InviteSheetRoot() {
  const [matchId, setMatchId] = useState<number | null>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const show = (event: Event) => {
      const id = Number((event as CustomEvent<number>).detail);
      if (!Number.isInteger(id) || id <= 0) return;
      opener.current = document.activeElement;
      setMatchId(id);
    };
    window.addEventListener(INVITE_SHEET_EVENT, show);
    return () => window.removeEventListener(INVITE_SHEET_EVENT, show);
  }, []);
  if (!matchId) return null;
  return (
    <InviteSheet
      key={matchId}
      matchId={matchId}
      onClose={() => {
        setMatchId(null);
        const element = opener.current;
        if (element instanceof HTMLElement && element.isConnected) setTimeout(() => element.focus(), 0);
      }}
    />
  );
}

export default InviteSheetRoot;
