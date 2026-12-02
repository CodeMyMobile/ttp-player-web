import { useEffect, useMemo, useState } from "react";
import { Check, MessageSquare, Search, Users, X } from "lucide-react";

import { getMyConnections, getPlayedWith } from "../../api/playerHistory";
import { Avatar } from "../../components/Avatar";
import { getMatchGroup, listMatchGroups } from "../../play-dates/services/matchGroups";
import { searchPlayers } from "../../play-dates/services/matches";
import { getAvatarUrlFromPlayer } from "../../play-dates/utils/avatar";
import { getPlayerSearchName, getPlayerSearchRating } from "../../play-dates/utils/playerSearch";
import { getStoredAuthToken } from "../../services/authToken";
import { levelText } from "./createMatchModel";
import {
  addInvitees,
  forgetFailedText,
  formatPhone,
  inviteProgress,
  inviteeKey,
  inviteeLabel,
  looksLikePhone,
  normalizePhone,
  openSpots,
  partnerDetail,
  partnerRows,
  type PartnerRow,
  readFailedTexts,
  toggleInvitee,
  waitlistLine,
  type FailedText,
  type Invitee,
} from "./inviteModel";

type Row = Record<string, unknown>;

/** A player from search, a group or played-with as an invitee. */
export const asPlayer = (row: Row): (Invitee & { kind: "player" }) | null => {
  const id = Number(row.user_id ?? row.player_id ?? row.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  const rating = getPlayerSearchRating(row);
  return {
    kind: "player",
    id,
    name: getPlayerSearchName(row) || "Player",
    avatarUrl: getAvatarUrlFromPlayer(row) || null,
    ntrp: rating === null || rating === undefined || rating === "" ? null : Number(rating) || null,
  };
};

export interface InviteGroup {
  id: number;
  name: string;
  count: number;
}

/** The host's groups (GET /player/match-groups). */
export function useInviteGroups(refresh = 0) {
  const [groups, setGroups] = useState<InviteGroup[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    listMatchGroups()
      .then((data: { groups?: Row[] }) => {
        if (cancelled) return;
        setGroups(
          (data?.groups ?? [])
            .map((group) => ({
              id: Number(group.id),
              name: String(group.name ?? "Group"),
              count: Number(group.member_count ?? (Array.isArray(group.members) ? group.members.length : 0)) || 0,
            }))
            .filter((group) => Number.isFinite(group.id)),
        );
      })
      .catch(() => {
        if (!cancelled) setGroups([]);
      });
    return () => {
      cancelled = true;
    };
  }, [refresh]);
  return groups;
}

/**
 * People the host has played with (GET /players/:id/played-with, with match counts) and hit
 * with (GET /players/me/connections): played with most first, then hit with.
 */
function usePlayPartners(viewerId: number | null) {
  const [rows, setRows] = useState<PartnerRow[] | null>(null);
  useEffect(() => {
    if (!viewerId) {
      setRows([]);
      return undefined;
    }
    const controller = new AbortController();
    const token = getStoredAuthToken();
    Promise.all([
      getPlayedWith(viewerId, { signal: controller.signal, token })
        .then((response) =>
          response.playedWith
            .filter((player) => player.userId !== viewerId)
            .map((player) => ({
              invitee: { kind: "player" as const, id: player.userId, name: player.name, avatarUrl: player.avatarUrl, ntrp: player.ntrp },
              together: player.matchCount,
            })),
        )
        .catch(() => []),
      // Before ttp-api #511 is live this 404s: played-with alone, as before.
      getMyConnections({ signal: controller.signal, token })
        .then((list) => list.filter((row) => row.id !== viewerId))
        .catch(() => []),
    ]).then(([played, connections]) => {
      if (!controller.signal.aborted) setRows(partnerRows(played, connections));
    });
    return () => controller.abort();
  }, [viewerId]);
  return rows;
}

function PersonRow({
  invitee,
  detail,
  picked,
  onToggle,
}: {
  invitee: Invitee & { kind: "player" };
  detail: string | null;
  picked: boolean;
  onToggle: () => void;
}) {
  return (
    <button type="button" role="checkbox" aria-checked={picked} className={`nm-person${picked ? " nm-person--on" : ""}`} onClick={onToggle}>
      <Avatar name={invitee.name} src={invitee.avatarUrl} id={invitee.id} size={40} decorative />
      <span className="nm-option__text">
        <span className="nm-person__name">{invitee.name}</span>
        {detail ? <span className="nm-option__sub">{detail}</span> : null}
      </span>
      <span className={`nm-tick${picked ? " nm-tick--on" : ""}`} aria-hidden="true">
        {picked ? <Check size={14} strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

const levelDetail = (invitee: Invitee) => (invitee.kind === "player" && invitee.ntrp ? levelText(invitee.ntrp) : null);

/**
 * "Who are you inviting?" (docs/SheetP1, P2): one search for names or numbers, the counter,
 * removable chips, groups, and people the host plays with. A number nobody has gets "Not on
 * The Tennis Plan yet" and a first-name field (a first name is enough).
 */
export function StepInvite({
  invites,
  formatLabel,
  playerLimit,
  viewerId,
  groups,
  onUpdate,
  onOpenGroup,
  onNewGroup,
}: {
  invites: Invitee[];
  formatLabel: string;
  playerLimit: number;
  viewerId: number | null;
  groups: InviteGroup[] | null;
  /** Changes the picked list from its latest value (quick taps don't overwrite each other). */
  onUpdate: (update: (current: Invitee[]) => Invitee[]) => void;
  onOpenGroup: (group: InviteGroup) => void;
  onNewGroup: () => void;
}) {
  const [query, setQuery] = useState("");
  const [firstName, setFirstName] = useState("");
  const [results, setResults] = useState<Invitee[] | null>(null);
  const [failed, setFailed] = useState<FailedText[]>(() => readFailedTexts());
  const partners = usePlayPartners(viewerId);
  const phoneMode = looksLikePhone(query);
  const phone = phoneMode ? normalizePhone(query) : "";
  const isPicked = (invitee: Invitee) => invites.some((existing) => inviteeKey(existing) === inviteeKey(invitee));
  const toggle = (invitee: Invitee) => onUpdate((current) => toggleInvitee(current, invitee));

  // Search as they type (names and numbers both), after a pause.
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
          if (cancelled) return;
          setResults((data?.players ?? []).map(asPlayer).filter((row): row is Invitee & { kind: "player" } => row !== null && row.id !== viewerId));
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, phoneMode, viewerId]);

  const addText = () => {
    const name = firstName.trim();
    if (!phone || !name) return;
    onUpdate((current) => addInvitees(current, [{ kind: "phone", phone, firstName: name }]));
    setQuery("");
    setFirstName("");
  };

  const counted = invites.length;
  const over = counted > openSpots(playerLimit);
  const pendingFailed = useMemo(() => failed.filter((row) => !invites.some((invitee) => invitee.kind === "phone" && invitee.phone === row.phone)), [failed, invites]);

  return (
    <div className="nm-when">
      <label className="nm-search nm-search--pinned">
        <Search size={18} className="nm-search__icon" aria-hidden="true" />
        <input
          className="nm-search__input"
          type="search"
          inputMode="text"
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

      <div className="nm-count" aria-live="polite">
        <span>
          {formatLabel} · {playerLimit} spots · you + {counted} invited
        </span>
        <strong>{inviteProgress(playerLimit, counted)}</strong>
      </div>
      {over ? <p className="nm-help">{waitlistLine(playerLimit)}</p> : null}

      {invites.length ? (
        <div className="nm-options__chips">
          {invites.map((invitee) => {
            const label = inviteeLabel(invitee);
            return (
              <span key={inviteeKey(invitee)} className="nm-chip">
                <span className="nm-chip__main">{label}</span>
                <button type="button" className="nm-chip__remove" aria-label={`Remove ${label}`} onClick={() => toggle(invitee)}>
                  <X size={14} aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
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
          <div className="nm-group">
            <p className="nm-group__label">Matches on the app</p>
            {results?.length ? (
              results.map((invitee) =>
                invitee.kind === "player" ? (
                  <PersonRow key={invitee.id} invitee={invitee} detail={levelDetail(invitee)} picked={isPicked(invitee)} onToggle={() => toggle(invitee)} />
                ) : null,
              )
            ) : (
              <p className="nm-help">{results === null ? "Looking…" : "No player has this number. Check it, or add them above."}</p>
            )}
          </div>
        </>
      ) : query.trim().length >= 2 ? (
        <div className="nm-group">
          <p className="nm-group__label">Players</p>
          {results === null ? <p className="nm-help">Looking…</p> : null}
          {results?.length === 0 ? <p className="nm-help">No players found. Try a mobile number to text them.</p> : null}
          {results?.map((invitee) =>
            invitee.kind === "player" ? (
              <PersonRow key={invitee.id} invitee={invitee} detail={levelDetail(invitee)} picked={isPicked(invitee)} onToggle={() => toggle(invitee)} />
            ) : null,
          )}
        </div>
      ) : (
        <>
          {pendingFailed.length ? (
            <div className="nm-group">
              <p className="nm-group__label">Texts that didn't send</p>
              {pendingFailed.map((row) => (
                <div key={row.phone} className="nm-failed">
                  <span className="nm-option__text">
                    <span className="nm-person__name">{row.firstName}</span>
                    <span className="nm-option__sub">{formatPhone(row.phone)}</span>
                  </span>
                  <button
                    type="button"
                    className="nm-chip-add"
                    onClick={() => onUpdate((current) => addInvitees(current, [{ kind: "phone", phone: row.phone, firstName: row.firstName }]))}
                  >
                    Invite again
                  </button>
                  <button
                    type="button"
                    className="nm-chip__remove"
                    aria-label={`Forget ${row.firstName}`}
                    onClick={() => {
                      forgetFailedText(row.phone);
                      setFailed(readFailedTexts());
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <div className="nm-group">
            <div className="nm-group__head">
              <p className="nm-group__label">Your groups</p>
              <button type="button" className="nm-link" onClick={onNewGroup}>
                New group
              </button>
            </div>
            {groups === null ? <p className="nm-help">Loading your groups…</p> : null}
            {groups?.length === 0 ? <p className="nm-help">No groups yet. Make one for the people you play with most.</p> : null}
            {groups?.length ? (
              <div className="nm-groups">
                {groups.map((group) => (
                  <button key={group.id} type="button" className="nm-groupcard" onClick={() => onOpenGroup(group)}>
                    <Users size={18} aria-hidden="true" />
                    <span className="nm-groupcard__name">{group.name}</span>
                    <span className="nm-option__sub">
                      {group.count} player{group.count === 1 ? "" : "s"}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {partners?.length ? (
            <div className="nm-group">
              <p className="nm-group__label">{partners.some((row) => row.hit) ? "Played or hit with" : "You play with"}</p>
              {partners.map((row) => (
                <PersonRow
                  key={row.invitee.id}
                  invitee={row.invitee}
                  detail={[partnerDetail(row), levelDetail(row.invitee)].filter(Boolean).join(" · ")}
                  picked={isPicked(row.invitee)}
                  onToggle={() => toggle(row.invitee)}
                />
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * "Pick from your group" (docs/SheetP3): the group's members, all ticked to start (bar anyone
 * already invited, who stays), Select all, and the waitlist line when it's more than the spots.
 */
export function GroupPicker({
  group,
  invites,
  playerLimit,
  viewerId,
  picked,
  onPicked,
  exclude,
}: {
  group: InviteGroup;
  invites: Invitee[];
  playerLimit: number;
  viewerId: number | null;
  picked: Invitee[] | null;
  onPicked: (members: Invitee[], all: Invitee[]) => void;
  /** People already in or invited to a posted match: left out of the list. */
  exclude?: ReadonlySet<number>;
}) {
  const [members, setMembers] = useState<Invitee[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMatchGroup(group.id)
      .then((data: Row) => {
        if (cancelled) return;
        const source = (data?.group && typeof data.group === "object" ? (data.group as Row) : data) ?? {};
        const rows = (Array.isArray(source.members) ? source.members : Array.isArray(data?.members) ? data.members : []) as Row[];
        const list = rows.map(asPlayer).filter((row): row is Invitee & { kind: "player" } => row !== null && row.id !== viewerId && !exclude?.has(row.id));
        setMembers(list);
        onPicked(list, list);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
    // Load once per group.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id]);

  if (error) return <p className="nm-help">This group couldn't be loaded. Go back and try again.</p>;
  if (!members) return <p className="nm-help">Loading {group.name}…</p>;

  const chosen = picked ?? [];
  const isChosen = (invitee: Invitee) => chosen.some((row) => inviteeKey(row) === inviteeKey(invitee));
  const already = (invitee: Invitee) => invites.some((row) => inviteeKey(row) === inviteeKey(invitee));
  const total = invites.length + chosen.filter((row) => !already(row)).length;

  return (
    <div className="nm-when">
      <div className="nm-group__head">
        <p className="nm-group__label">
          {group.name} · {members.length} players · {chosen.length} selected
        </p>
        <button
          type="button"
          className="nm-link"
          onClick={() => onPicked(chosen.length === members.length ? [] : members, members)}
        >
          {chosen.length === members.length ? "Clear all" : "Select all"}
        </button>
      </div>
      {total > openSpots(playerLimit) ? (
        <p className="nm-note-box">Inviting more people than spots? {waitlistLine(playerLimit)}</p>
      ) : null}
      {members.map((invitee) =>
        invitee.kind === "player" ? (
          <PersonRow
            key={invitee.id}
            invitee={invitee}
            detail={already(invitee) ? "Already invited" : levelDetail(invitee)}
            picked={isChosen(invitee)}
            onToggle={() => onPicked(toggleInvitee(chosen, invitee), members)}
          />
        ) : null,
      )}
    </div>
  );
}
