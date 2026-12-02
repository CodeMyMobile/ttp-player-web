import type { ReactNode } from "react";

import { Avatar } from "../../components/Avatar";
import { spotsSummary } from "./matchDetailsModel";
import "./MatchDetails.css";

export interface StatusCardPlayer {
  key: string;
  name: string;
  photo: string | null;
  id: string | number | null;
}

const MAX_FACES = 4;

/**
 * The host's status card: who's in (the first four faces, "+N", and a dashed circle while a
 * spot is open) with "7 of 8 · 1 spot left", a progress bar, the primary action ("Fill the last
 * spot" while spots are open), then Add to calendar and Copy link side by side.
 */
export function MatchStatusCard({
  players,
  count,
  limit,
  open,
  waiting = null,
  primary = null,
  calendar = null,
  copy = null,
  footer = null,
  note = null,
}: {
  players: StatusCardPlayer[];
  count: number;
  limit: number | null;
  open: number;
  /** "3 waiting ›" (to the waitlist), when anyone is. */
  waiting?: { count: number; onClick: (() => void) | null } | null;
  primary?: { label: string; onClick: () => void; icon?: ReactNode } | null;
  /** The Add to calendar menu. */
  calendar?: ReactNode;
  copy?: { label: string; onClick: () => void; disabled?: boolean } | null;
  footer?: ReactNode;
  /** Under the bar: "3 invited · waiting for a reply". */
  note?: string | null;
}) {
  const summary = spotsSummary(count, limit, open);
  const faces = players.slice(0, MAX_FACES);
  const more = Math.max(0, count - faces.length);
  const names = players.map((player) => player.name.split(/\s+/)[0]);
  const label = `${summary.count}${summary.rest.replace(/^ · /, ", ").replace(/^ in$/, " in")}: ${
    names.slice(0, 2).join(", ") + (count > 2 ? `, and ${count - 2} other${count - 2 === 1 ? "" : "s"}` : "")
  }`;
  const percent = limit ? Math.min(100, Math.round((count / limit) * 100)) : null;

  return (
    <section className="md-status" aria-label="Your match">
      <div className="md-status__who">
        <span className="md-status__faces" role="img" aria-label={label}>
          {faces.map((player) => (
            <Avatar key={player.key} className="md-status__face" name={player.name} src={player.photo} id={player.id} size={30} decorative />
          ))}
          {more ? (
            <span className="md-status__face md-status__face--more" aria-hidden="true">
              +{more}
            </span>
          ) : null}
          {open > 0 ? <span className="md-status__open" aria-hidden="true" /> : null}
        </span>
        <span className="md-status__count" aria-hidden="true">
          <b>{summary.count}</b>
          {summary.rest}
        </span>
      </div>
      {waiting && waiting.count > 0 ? (
        waiting.onClick ? (
          <button type="button" className="md-status__waiting" onClick={waiting.onClick}>
            {waiting.count} waiting ›
          </button>
        ) : (
          <p className="md-status__waiting">{waiting.count} waiting</p>
        )
      ) : null}
      {percent !== null ? (
        <div className="md-status__bar" aria-hidden="true">
          <span style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {note ? <p className="md-status__note">{note}</p> : null}
      {primary ? (
        <button type="button" className="md-btn md-btn--primary" onClick={primary.onClick}>
          {primary.icon}
          {primary.label}
        </button>
      ) : null}
      {calendar || copy ? (
        <div className="md-status__pair">
          {calendar}
          {copy ? (
            <button type="button" className="md-btn md-btn--soft" onClick={copy.onClick} disabled={copy.disabled}>
              {copy.label}
            </button>
          ) : null}
        </div>
      ) : null}
      {footer}
    </section>
  );
}
