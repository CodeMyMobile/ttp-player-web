import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Link2, MessageSquare, Search, X } from "lucide-react";

import {
  listRecommendedPlayers,
  searchPlayers,
  sendInvites,
  updateMatch,
  getShareLink,
} from "../services/matches";
import {
  formatPhone,
  initialsOf,
  isOverSpots,
  looksLikePhone,
  nameProblem,
  normalizePhone,
  phonePayload,
  pickableRows,
  playerIdOf,
  sendErrorOf,
  sendLabel,
  spotsLine,
} from "../utils/invitePicker";

/**
 * Tracks the part of the screen the keyboard leaves visible (window.visualViewport), so the
 * screen fits it and the send bar sits just above the keyboard on iOS and Android alike.
 */
const useVisibleViewport = () => {
  const [box, setBox] = useState(null);
  useEffect(() => {
    const viewport = typeof window !== "undefined" ? window.visualViewport : null;
    if (!viewport) return undefined;
    const update = () => setBox({ height: Math.round(viewport.height), top: Math.round(viewport.offsetTop) });
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return box;
};

const nameOf = (player) => player?.full_name || player?.name || "Player";

const subtitleOf = (player) => {
  if (Array.isArray(player?.reasons) && player.reasons.length) return player.reasons.join(" · ");
  const level = player?.usta_rating ?? player?.ntrp ?? player?.skill_level ?? null;
  return level ? `NTRP ${level}` : null;
};

const pictureOf = (player) => {
  const url = player?.profile_picture || player?.avatar || player?.photo_url || "";
  return /^https?:\/\/.+\.(png|jpe?g|webp|gif)(\?|$)/i.test(url) ? url : null;
};

/** One player row: tap anywhere to pick or unpick. A circle on the right ticks when picked. */
function PlayerRow({ player, selected, onToggle }) {
  const name = nameOf(player);
  const subtitle = subtitleOf(player);
  const picture = pictureOf(player);
  return (
    <li>
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        onClick={() => onToggle(player)}
        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
          selected ? "bg-violet-50" : "bg-white hover:bg-slate-50"
        }`}
      >
        {picture ? (
          <img src={picture} alt="" className="h-10 w-10 flex-none rounded-full object-cover" />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-600"
          >
            {initialsOf(name)}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-slate-900">{name}</span>
          {subtitle ? <span className="block truncate text-[13px] text-slate-500">{subtitle}</span> : null}
        </span>
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 flex-none items-center justify-center rounded-full border-2 transition-colors ${
            selected ? "border-violet-500 bg-violet-500 text-white" : "border-slate-300 bg-white"
          }`}
        >
          {selected ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
        </span>
      </button>
    </li>
  );
}

/**
 * "Invite players" for a match (Match details → Invite players): one selection flow. Search
 * (or a phone number) at the top, picks as chips under it, suggestions and results as rows to
 * tick, and one "Send N invites" bar that sends everything in a single request.
 *
 * Full screen and sized to the visible viewport, so the bar stays above the keyboard. The
 * bottom tab bar is hidden while it's open (App.jsx).
 */
export default function InvitePlayersScreen({
  matchId,
  matchData,
  dateLabel,
  excludedIds,
  inviteMatchStatus,
  onPublished,
  onClose,
  onSent,
}) {
  const searchRef = useRef(null);
  const firstNameRef = useRef(null);
  const viewport = useVisibleViewport();

  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [suggestionsState, setSuggestionsState] = useState("loading");
  const [picked, setPicked] = useState(() => new Map());
  const [contacts, setContacts] = useState(() => new Map());
  const [contactName, setContactName] = useState({ first: "", last: "" });
  const [contactError, setContactError] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [errorPhones, setErrorPhones] = useState([]);
  const [linkCopied, setLinkCopied] = useState(false);

  const excluded = useMemo(() => {
    const ids = new Set(excludedIds instanceof Set ? excludedIds : excludedIds || []);
    const host = Number(matchData?.hostId);
    if (Number.isFinite(host) && host > 0) ids.add(host);
    return ids;
  }, [excludedIds, matchData?.hostId]);

  // Nothing else on the page scrolls behind the screen.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setSuggestionsState("loading");
    listRecommendedPlayers(matchId)
      .then((data) => {
        if (!alive) return;
        setSuggestions(Array.isArray(data?.players) ? data.players : []);
        setSuggestionsState("ready");
      })
      .catch(() => {
        if (alive) setSuggestionsState("error");
      });
    return () => {
      alive = false;
    };
  }, [matchId]);

  const term = search.trim();
  const isSearching = term.length >= 2;
  const phone = looksLikePhone(term) ? normalizePhone(term) : null;

  useEffect(() => {
    if (!isSearching) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    let alive = true;
    setSearching(true);
    const timer = setTimeout(() => {
      searchPlayers({ search: term, page: 1, perPage: 20 })
        .then((data) => {
          if (alive) setResults(Array.isArray(data?.players) ? data.players : []);
        })
        .catch(() => {
          if (alive) setResults([]);
        })
        .finally(() => {
          if (alive) setSearching(false);
        });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [isSearching, term]);

  const suggestionRows = useMemo(() => pickableRows(suggestions, excluded), [suggestions, excluded]);
  const resultRows = useMemo(() => pickableRows(results, excluded), [results, excluded]);
  const pickedCount = picked.size + contacts.size;
  const openSpots = Number.isFinite(Number(matchData?.playerCount)) && Number.isFinite(Number(matchData?.occupied))
    ? Math.max(Number(matchData.playerCount) - Number(matchData.occupied), 0)
    : null;
  const overSpots = isOverSpots(openSpots, pickedCount);

  const togglePlayer = useCallback((player) => {
    const id = playerIdOf(player);
    if (id === null) return;
    setSendError("");
    setPicked((previous) => {
      const next = new Map(previous);
      if (next.has(id)) next.delete(id);
      else next.set(id, player);
      return next;
    });
  }, []);

  const removeContact = (key) => {
    setSendError("");
    setContacts((previous) => {
      const next = new Map(previous);
      next.delete(key);
      return next;
    });
  };

  const addContact = (event) => {
    event.preventDefault();
    if (!phone) return;
    const problem = nameProblem(contactName.first, contactName.last);
    if (problem) {
      setContactError(problem);
      firstNameRef.current?.focus();
      return;
    }
    setContacts((previous) => {
      const next = new Map(previous);
      next.set(phone, { key: phone, phone, firstName: contactName.first.trim(), lastName: contactName.last.trim() });
      return next;
    });
    setContactName({ first: "", last: "" });
    setContactError("");
    setSendError("");
    setSearch("");
    searchRef.current?.focus();
  };

  const focusSearch = () => {
    searchRef.current?.focus();
    searchRef.current?.scrollIntoView?.({ block: "nearest" });
  };

  const copyLink = async () => {
    try {
      const { shareUrl } = await getShareLink(matchId);
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setLinkCopied(false);
    }
  };

  const send = async () => {
    if (pickedCount === 0 || sending) return;
    setSending(true);
    setSendError("");
    setErrorPhones([]);
    try {
      if (String(inviteMatchStatus || "").toLowerCase() === "draft") {
        await updateMatch(matchId, { status: "upcoming" });
        onPublished?.();
      }
      await sendInvites(matchId, {
        playerIds: Array.from(picked.keys()),
        phoneNumbers: phonePayload(Array.from(contacts.values())),
      });
      onSent(pickedCount);
    } catch (error) {
      // The API sends all or none, so everyone stays picked; the numbers at fault are marked.
      const { message, phones } = sendErrorOf(error);
      setSendError(message);
      setErrorPhones(phones);
    } finally {
      setSending(false);
    }
  };

  const title = [matchData?.format, dateLabel, spotsLine(openSpots, 0)].filter(Boolean).join(" · ");
  const showPhoneRow = isSearching && Boolean(phone) && searching === false && resultRows.length === 0;
  const phoneWithoutCountry = isSearching && looksLikePhone(term) && phone === null;

  return (
    <div
      className="fixed inset-x-0 top-0 z-[300] flex flex-col bg-slate-50"
      style={{ height: viewport ? `${viewport.height}px` : "100dvh", transform: viewport ? `translateY(${viewport.top}px)` : undefined }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-players-title"
    >
      <div className="mx-auto flex h-full w-full max-w-xl flex-col bg-white sm:border-x sm:border-slate-200">
        <header className="flex-none border-b border-slate-200 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-ml-2 flex h-10 w-10 flex-none items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="min-w-0 pt-1.5">
              <h1 id="invite-players-title" className="text-lg font-bold leading-tight text-slate-900">
                Invite players
              </h1>
              {title ? <p className="truncate text-[13px] text-slate-500">{title}</p> : null}
            </div>
          </div>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              type="search"
              inputMode="search"
              autoComplete="off"
              aria-label="Search name or enter phone number"
              placeholder="Search name or enter phone number"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setContactError("");
              }}
              className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-[16px] text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200"
            />
          </div>
          {pickedCount > 0 ? (
            <ul className="mt-2.5 flex max-h-[76px] flex-wrap gap-1.5 overflow-y-auto" aria-label="Selected">
              {Array.from(picked.entries()).map(([id, player]) => (
                <li key={`p-${id}`}>
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 py-1 pl-3 pr-1 text-[13px] font-semibold text-violet-800">
                    {nameOf(player)}
                    <button
                      type="button"
                      onClick={() => togglePlayer(player)}
                      aria-label={`Remove ${nameOf(player)}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-violet-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </li>
              ))}
              {Array.from(contacts.values()).map((contact) => {
                const failed = errorPhones.includes(contact.phone);
                return (
                  <li key={`c-${contact.key}`}>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full py-1 pl-3 pr-1 text-[13px] font-semibold ${
                        failed ? "bg-red-50 text-red-700 ring-1 ring-red-300" : "bg-violet-100 text-violet-800"
                      }`}
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      {`${contact.firstName} ${contact.lastName}`}
                      <button
                        type="button"
                        onClick={() => removeContact(contact.key)}
                        aria-label={`Remove ${contact.firstName} ${contact.lastName}`}
                        className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-violet-200"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {isSearching ? (
            <section aria-label="Search results" className="pb-2">
              {resultRows.length ? (
                <ul className="divide-y divide-slate-100">
                  {resultRows.map((player) => (
                    <PlayerRow key={playerIdOf(player)} player={player} selected={picked.has(playerIdOf(player))} onToggle={togglePlayer} />
                  ))}
                </ul>
              ) : null}
              {showPhoneRow ? (
                <form onSubmit={addContact} className="m-4 rounded-2xl border border-violet-200 bg-violet-50 p-4">
                  <p className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
                    <MessageSquare className="h-4 w-4 text-violet-600" aria-hidden="true" />
                    Text an invite to {formatPhone(phone)}
                  </p>
                  <p className="mt-1 text-[13px] text-slate-600">They'll get a text with a link to RSVP.</p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <input
                      ref={firstNameRef}
                      aria-label="First name"
                      placeholder="First name"
                      autoComplete="off"
                      value={contactName.first}
                      onChange={(event) => setContactName((previous) => ({ ...previous, first: event.target.value }))}
                      className="h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-[16px] focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200"
                    />
                    <input
                      aria-label="Last name"
                      placeholder="Last name"
                      autoComplete="off"
                      value={contactName.last}
                      onChange={(event) => setContactName((previous) => ({ ...previous, last: event.target.value }))}
                      className="h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-[16px] focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200"
                    />
                  </div>
                  {contactError ? <p className="mt-2 text-[13px] font-medium text-red-600" role="alert">{contactError}</p> : null}
                  <button type="submit" className="mt-3 h-10 w-full rounded-lg bg-violet-500 text-sm font-semibold text-white hover:bg-violet-600">
                    Add to invites
                  </button>
                </form>
              ) : null}
              {phoneWithoutCountry ? (
                <p className="px-4 py-4 text-sm text-slate-600">Add the country code to text a number outside the US, for example +44.</p>
              ) : null}
              {searching === false && resultRows.length === 0 && showPhoneRow === false && phoneWithoutCountry === false ? (
                <p className="px-4 py-4 text-sm text-slate-600">No players match "{term}". Try another name, or enter their phone number to text them an invite.</p>
              ) : null}
              {searching && resultRows.length === 0 ? <p className="px-4 py-4 text-sm text-slate-500">Searching…</p> : null}
            </section>
          ) : (
            <section aria-labelledby="invite-suggested-title" className="pb-2">
              <h2 id="invite-suggested-title" className="px-4 pb-1 pt-4 text-[13px] font-semibold text-slate-500">
                Suggested players
              </h2>
              {suggestionsState === "loading" ? (
                <p className="px-4 py-3 text-sm text-slate-500">Finding players who could join…</p>
              ) : suggestionsState === "error" ? (
                <p className="px-4 py-3 text-sm text-slate-600">Suggestions didn't load. Search by name instead.</p>
              ) : suggestionRows.length ? (
                <ul className="divide-y divide-slate-100">
                  {suggestionRows.map((player) => (
                    <PlayerRow key={playerIdOf(player)} player={player} selected={picked.has(playerIdOf(player))} onToggle={togglePlayer} />
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-3 text-sm text-slate-600">No suggestions yet. Search for players by name above.</p>
              )}
            </section>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 pb-6 pt-3">
            <button type="button" onClick={focusSearch} className="text-sm font-semibold text-violet-700 hover:text-violet-800">
              Not on the app? Invite by text
            </button>
            <button type="button" onClick={copyLink} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-800">
              <Link2 className="h-4 w-4" aria-hidden="true" />
              {linkCopied ? "Link copied" : "Copy invite link"}
            </button>
          </div>
        </div>

        <footer className="flex-none border-t border-slate-200 bg-white px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          {sendError ? (
            <p className="mb-2 text-[13px] font-medium text-red-600" role="alert">{sendError}</p>
          ) : null}
          {pickedCount > 0 ? (
            <p className={`mb-2 text-[13px] ${overSpots ? "font-medium text-amber-700" : "text-slate-500"}`} aria-live="polite">
              {spotsLine(openSpots, pickedCount)}
            </p>
          ) : null}
          <button
            type="button"
            onClick={send}
            disabled={pickedCount === 0 || sending}
            className="h-12 w-full rounded-xl bg-violet-500 text-[15px] font-semibold text-white transition hover:bg-violet-600 disabled:bg-slate-200 disabled:text-slate-500"
          >
            {sending ? "Sending…" : sendLabel(pickedCount)}
          </button>
        </footer>
      </div>
    </div>
  );
}
