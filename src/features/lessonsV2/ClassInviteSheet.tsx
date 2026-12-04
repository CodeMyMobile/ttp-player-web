import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Search, X } from "lucide-react";

import { Avatar } from "../../components/Avatar";
import { getMyCircle } from "../../api/circle";
import { inviteToClass, type ClassPage } from "../../api/lessonClasses";
import { getStoredAuthToken } from "../../services/authToken";
import { inviteCandidates, inviteSummary, matchesSearch, type InviteCandidate } from "./classInviteModel";
import "./ClassInviteSheet.css";

const MAX_INVITES = 50;

/**
 * "Invite from my circle" for a class (VITE_LESSONS_V2, brief K): the player's circle, people
 * whose level fits the class first, minus anyone already going. Sending invites them through
 * ttp-api #554: an in-app notification each, and a text where they allow texts. Nobody is invited
 * to the same class twice; the summary says who was already booked or already invited.
 */
export default function ClassInviteSheet({
  page,
  onClose,
  onSent,
}: {
  page: ClassPage;
  onClose: () => void;
  onSent: (summary: string) => void;
}) {
  const lesson = page.class;
  const [members, setMembers] = useState<InviteCandidate[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const goingIds = page.going.players.map((person) => person.id);
    getMyCircle({ signal: controller.signal })
      .then((response) => setMembers(inviteCandidates(response.members ?? [], lesson.level, goingIds)))
      .catch((cause) => {
        if (cause?.name !== "AbortError") setLoadError(true);
      });
    return () => controller.abort();
  }, [lesson.level, page.going.players]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !sending) onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose, sending]);

  const shown = useMemo(() => (members ?? []).filter((member) => matchesSearch(member, query)), [members, query]);
  const fitting = shown.filter((member) => member.fits);
  const others = shown.filter((member) => !member.fits);

  const toggle = (id: number) => {
    setError("");
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_INVITES) next.add(id);
      return next;
    });
  };

  const send = async () => {
    const token = getStoredAuthToken();
    if (!token || !picked.size || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await inviteToClass({ id: lesson.id, token, userIds: [...picked] });
      const byId = new Map((members ?? []).map((member) => [member.id, member.firstName]));
      onSent(inviteSummary(result, byId));
    } catch {
      setError("The invites didn't send. Try again.");
      setSending(false);
    }
  };

  const row = (member: InviteCandidate) => {
    const on = picked.has(member.id);
    return (
      <li key={member.id}>
        <button type="button" className={`cis-person${on ? " is-on" : ""}`} aria-pressed={on} onClick={() => toggle(member.id)} disabled={sending}>
          <Avatar name={member.name} src={member.photo} id={member.id} size={40} decorative />
          <span className="cis-person__text">
            <span className="cis-person__name">{member.name}</span>
            {member.level !== null ? <span className="cis-person__level">{member.level.toFixed(1)}</span> : null}
          </span>
          <span className="cis-person__check" aria-hidden="true">
            {on ? <Check /> : null}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="cis-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget && !sending) onClose(); }}>
      <section className="cis-sheet" role="dialog" aria-modal="true" aria-labelledby="cis-title">
        <header className="cis-head">
          <span className="cis-head__text">
            <h2 id="cis-title" className="cis-head__title">
              Invite from your circle
            </h2>
            <span className="cis-head__sub">
              {lesson.title}
              {lesson.coach.first_name ? ` with ${lesson.coach.first_name}` : ""}
            </span>
          </span>
          <button ref={closeRef} type="button" className="cis-close" aria-label="Close" onClick={onClose} disabled={sending}>
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="cis-body">
          {loadError ? (
            <p className="cis-note" role="alert">
              Couldn&apos;t load your circle. Close and try again.
            </p>
          ) : members === null ? (
            <p className="cis-note" role="status">
              Loading your circle…
            </p>
          ) : members.length === 0 ? (
            <div className="cis-empty">
              <p className="cis-note">Nobody in your circle to invite yet.</p>
              <Link className="cis-empty__link" to="/settings/profile?tab=circle">
                Add people to your circle
              </Link>
            </div>
          ) : (
            <>
              <label className="cis-search">
                <Search aria-hidden="true" />
                <input type="search" placeholder="Search your circle" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search your circle" />
              </label>
              {fitting.length ? (
                <>
                  <h3 className="cis-group">Play {lesson.level ? lesson.level.label : "at this level"}</h3>
                  <ul className="cis-list">{fitting.map(row)}</ul>
                </>
              ) : null}
              {others.length ? (
                <>
                  <h3 className="cis-group">{fitting.length ? "Others in your circle" : "Your circle"}</h3>
                  <ul className="cis-list">{others.map(row)}</ul>
                </>
              ) : null}
              {!shown.length ? <p className="cis-note">Nobody matches “{query}”.</p> : null}
              <p className="cis-fine">They get an invite in the app, and a text if they have texts turned on. Nobody is invited to a class twice.</p>
            </>
          )}
        </div>

        <footer className="cis-foot">
          {error ? (
            <p className="cis-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="button" className="cis-send" onClick={() => void send()} disabled={!picked.size || sending}>
            {sending ? "Sending…" : picked.size ? `Invite ${picked.size}` : "Pick people to invite"}
          </button>
        </footer>
      </section>
    </div>
  );
}
