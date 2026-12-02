import { useState } from "react";
import { ChevronRight, X } from "lucide-react";

import type { MatchCreateContext } from "../../api/matchCreate";
import { Avatar } from "../../components/Avatar";
import { matchPointsLine } from "../../play-dates/utils/matchPointsLine";
import {
  REPEAT_WEEKS,
  cardWhoLabel,
  formatOption,
  hasOptions,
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
  more,
}: {
  draft: MatchDraft;
  hostLevel: number | null;
  context: MatchCreateContext | null;
  onEdit: (step: StepKey) => void;
  onChange: (patch: Partial<MatchDraft>) => void;
  /** "+ Add another match" and Repeat weekly, when this is the only match. */
  more: { repeat: boolean; onRepeat: (on: boolean) => void; onAddAnother: () => void } | null;
}) {
  const [noteOpen, setNoteOpen] = useState(Boolean(draft.notes));
  const points = matchPointsLine(context?.points ?? null, more?.repeat ? REPEAT_WEEKS : 1) as { balance: string | null; earn: string } | null;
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

      {more ? (
        <>
          <button type="button" className="nm-chip-add nm-add-match" onClick={more.onAddAnother}>
            + Add another match
          </button>
          <RepeatSwitch repeat={more.repeat} onRepeat={more.onRepeat} several={false} />
        </>
      ) : null}

      {points ? (
        <div className="nm-points">
          <p>{points.earn}</p>
          {points.balance ? <p className="nm-points__balance">{points.balance}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function RepeatSwitch({ repeat, onRepeat, several }: { repeat: boolean; onRepeat: (on: boolean) => void; several: boolean }) {
  return (
    <div className="nm-extras">
      <label className="nm-extras__row">
        <span className="nm-extras__text">
          <span className="nm-extras__title">Repeat weekly</span>
          <span className="nm-extras__sub">Post {several ? "these" : "it"} every week for the next {REPEAT_WEEKS} weeks</span>
        </span>
        <input type="checkbox" role="switch" className="nm-switch" checked={repeat} onChange={(event) => onRepeat(event.target.checked)} />
      </label>
    </div>
  );
}

/**
 * Several matches ready (docs/Sheet5b.dc.html): a card each (what, when, where, who, and
 * "Players pick · first pick locks" when it has options) with Edit and remove; "+ Add another
 * match"; Repeat weekly.
 */
export function StepReviewAll({
  drafts,
  hostLevel,
  context,
  repeat,
  onRepeat,
  onEdit,
  onRemove,
  onAddAnother,
}: {
  drafts: MatchDraft[];
  hostLevel: number | null;
  context: MatchCreateContext | null;
  repeat: boolean;
  onRepeat: (on: boolean) => void;
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
  onAddAnother: () => void;
}) {
  const count = drafts.length * (repeat ? REPEAT_WEEKS : 1);
  const points = matchPointsLine(context?.points ?? null, count) as { balance: string | null; earn: string } | null;
  return (
    <div className="nm-when">
      {drafts.map((draft, index) => {
        const format = formatOption(draft.format)?.label ?? "Match";
        return (
          <div key={index} className="nm-card">
            <div className="nm-card__head">
              <span className="nm-card__num" aria-hidden="true">
                {index + 1}
              </span>
              <span className="nm-card__title">{format}</span>
              <button type="button" className="nm-link" onClick={() => onEdit(index)} aria-label={`Edit match ${index + 1}, ${format}`}>
                Edit
              </button>
              <button type="button" className="nm-chip__remove" onClick={() => onRemove(index)} aria-label={`Remove match ${index + 1}, ${format}`}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <span className="nm-card__line">{whenReviewLabel(draft)}</span>
            <span className="nm-card__line">{whereReviewLabel(draft)}</span>
            <span className="nm-card__line">{cardWhoLabel(draft, hostLevel)}</span>
            {hasOptions(draft) ? <span className="nm-card__tag">Players pick · first pick locks</span> : null}
          </div>
        );
      })}
      <button type="button" className="nm-chip-add nm-add-match" onClick={onAddAnother}>
        + Add another match
      </button>
      <RepeatSwitch repeat={repeat} onRepeat={onRepeat} several />
      {points ? (
        <div className="nm-points">
          <p>{points.earn}</p>
          {points.balance ? <p className="nm-points__balance">{points.balance}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
