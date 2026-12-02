import { Avatar } from "../../components/Avatar";
import type { InviteListRow } from "./fillModel";
import "./MatchDetails.css";

/**
 * The host's Invites (docs/Invite3): everyone invited or texted, with a friendly status each,
 * and "Invite more" for the Invite players sheet.
 */
export function MatchInvites({ rows, onInviteMore }: { rows: InviteListRow[]; onInviteMore: (() => void) | null }) {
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
          {rows.map((row) => (
            <li key={row.key} className="md-player">
              <Avatar name={row.name} src={row.photo} id={row.playerId} size={36} decorative />
              <span className="md-player__text">
                <span className="md-player__name">{row.name}</span>
                <span className={`md-invite-pill md-invite-pill--${row.tone}`}>{row.label}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="md-invites__empty">Nobody invited yet. Invite players or text a group to fill the match.</p>
      )}
      {rows.length ? (
        // True today: the API turns later yeses into "Join the waitlist". Pending invitees aren't
        // told the moment it fills (see the I3 report).
        <p className="md-invites__note">When someone says yes, the spot fills. After that, anyone who says yes can join the waitlist.</p>
      ) : null}
    </section>
  );
}
