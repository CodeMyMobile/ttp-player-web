import { useState } from "react";

import { Avatar } from "../../components/Avatar";
import type { InviteListRow } from "./fillModel";
import "./MatchDetails.css";

/**
 * The host's Invites (docs/Invite3): everyone invited or texted, with a friendly status each,
 * "Invite more" for the Invite players sheet, and Nudge for an unanswered invite while a spot
 * is open (once a day each).
 */
export function MatchInvites({
  rows,
  onInviteMore,
  onNudge = null,
}: {
  rows: InviteListRow[];
  onInviteMore: (() => void) | null;
  /** Null while the match is full: nobody's nudged then. Resolves true when it went. */
  onNudge?: ((row: InviteListRow) => Promise<boolean>) | null;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  // Nudged here, before the match reloads with the time.
  const [nudged, setNudged] = useState<Set<string>>(() => new Set());

  return (
    <section className="md-invites" aria-labelledby="md-invites-title">
      <div className="md-section-head">
        <h2 id="md-invites-title">Invites</h2>
        {onInviteMore ? (
          <button type="button" className="md-link md-link--tap" onClick={onInviteMore}>
            Invite more
          </button>
        ) : null}
      </div>
      {rows.length ? (
        <ul className="md-players">
          {rows.map((row) => {
            const wait = nudged.has(row.key) ? "Nudged just now" : row.nudge?.wait ?? null;
            return (
              <li key={row.key} className="md-player">
                <Avatar name={row.name} src={row.photo} id={row.playerId} size={36} decorative />
                <span className="md-player__text">
                  <span className="md-player__name">{row.name}</span>
                  <span className={`md-invite-pill md-invite-pill--${row.tone}`}>{row.label}</span>
                </span>
                {onNudge && row.nudge ? (
                  wait ? (
                    <span className="md-invite-nudged">{wait}</span>
                  ) : (
                    <button
                      type="button"
                      className="md-nudge"
                      disabled={busy !== null}
                      aria-label={`Nudge ${row.name}`}
                      onClick={async () => {
                        setBusy(row.key);
                        const ok = await onNudge(row);
                        setBusy(null);
                        if (ok) setNudged((current) => new Set(current).add(row.key));
                      }}
                    >
                      {busy === row.key ? "Nudging…" : "Nudge"}
                    </button>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="md-invites__empty">Nobody invited yet. Invite players or text a group to fill the match.</p>
      )}
      {rows.length ? (
        // True today: the API turns later yeses into "Join the waitlist". Paul chose not to tell
        // pending invitees when it fills (2026-12-02); the host can Nudge them instead.
        <p className="md-invites__note">When someone says yes, the spot fills. After that, anyone who says yes can join the waitlist.</p>
      ) : null}
    </section>
  );
}
