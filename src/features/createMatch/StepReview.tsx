import { useState } from "react";
import { ChevronRight } from "lucide-react";

import type { MatchCreateContext } from "../../api/matchCreate";
import { Avatar } from "../../components/Avatar";
import { matchPointsLine } from "../../play-dates/utils/matchPointsLine";
import {
  whatLabel,
  whenReviewLabel,
  whereReviewLabel,
  whoLabel,
  type MatchDraft,
  type StepKey,
} from "./createMatchModel";
import { inviteeKey, openSpots, waitlistLine } from "./inviteModel";

/**
 * Step 5 "Ready to post?": what, when, where and who, each with Edit; "I'll bring balls";
 * a note; and the points line when a shop funds organising points.
 */
export function StepReview({
  draft,
  hostLevel,
  context,
  onEdit,
  onChange,
}: {
  draft: MatchDraft;
  hostLevel: number | null;
  context: MatchCreateContext | null;
  onEdit: (step: StepKey) => void;
  onChange: (patch: Partial<MatchDraft>) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(Boolean(draft.notes));
  const points = matchPointsLine(context?.points ?? null, 1) as { balance: string | null; earn: string } | null;
  const rows: { key: StepKey; label: string; value: string }[] = [
    { key: "what", label: "What", value: whatLabel(draft) },
    { key: "when", label: "When", value: whenReviewLabel(draft) },
    { key: "where", label: "Where", value: whereReviewLabel(draft) },
    { key: "who", label: "Who", value: whoLabel(draft, hostLevel) },
  ];

  return (
    <div className="nm-when">
      <div className="nm-review">
        {rows.map((row) => (
          <button key={row.key} type="button" className="nm-review__row" onClick={() => onEdit(row.key)} aria-label={`${row.label}: ${row.value}. Edit`}>
            <span className="nm-review__label">{row.label}</span>
            <span className="nm-review__value">{row.value}</span>
            <span className="nm-review__edit" aria-hidden="true">
              Edit
            </span>
          </button>
        ))}
        {draft.type === "private" && draft.invites.length ? (
          <button type="button" className="nm-review__row" onClick={() => onEdit("invite")} aria-label={`Inviting ${draft.invites.length}. Edit`}>
            <span className="nm-review__label">Inviting</span>
            <span className="nm-review__value nm-review__faces">
              <span className="nm-faces" aria-hidden="true">
                {draft.invites.slice(0, 4).map((invitee) => (
                  <Avatar
                    key={inviteeKey(invitee)}
                    name={invitee.kind === "player" ? invitee.name : invitee.firstName}
                    src={invitee.kind === "player" ? invitee.avatarUrl : null}
                    id={invitee.kind === "player" ? invitee.id : invitee.phone}
                    size={26}
                    decorative
                  />
                ))}
              </span>
              {draft.invites.length} player{draft.invites.length === 1 ? "" : "s"}
            </span>
            <span className="nm-review__edit" aria-hidden="true">
              Edit
            </span>
          </button>
        ) : null}
      </div>
      {draft.type === "private" && draft.invites.length ? (
        <p className="nm-help">
          We'll text and notify {draft.invites.length === 1 ? "them" : `all ${draft.invites.length}`}.
          {draft.invites.length > openSpots(draft.playerLimit) ? ` ${waitlistLine(draft.playerLimit)}` : ""}
        </p>
      ) : null}

      <div className="nm-extras">
        <label className="nm-extras__row">
          <span className="nm-extras__title">I'll bring balls</span>
          <input
            type="checkbox"
            role="switch"
            className="nm-switch"
            checked={draft.balls}
            onChange={(event) => onChange({ balls: event.target.checked })}
          />
        </label>
        {noteOpen ? (
          <label className="nm-extras__row nm-extras__row--note">
            <span className="nm-extras__title">Note</span>
            <textarea
              className="nm-note"
              rows={3}
              maxLength={500}
              placeholder="Which courts, where to park"
              value={draft.notes}
              autoFocus={!draft.notes}
              onChange={(event) => onChange({ notes: event.target.value })}
            />
          </label>
        ) : (
          <button type="button" className="nm-extras__row" onClick={() => setNoteOpen(true)}>
            <span className="nm-extras__text">
              <span className="nm-extras__title">Add a note</span>
              <span className="nm-extras__sub">Which courts, where to park</span>
            </span>
            <ChevronRight size={18} className="nm-option__chevron" aria-hidden="true" />
          </button>
        )}
      </div>

      {points ? (
        <div className="nm-points">
          <p>{points.earn}</p>
          {points.balance ? <p className="nm-points__balance">{points.balance}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
