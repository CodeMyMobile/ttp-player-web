import { Check, Globe, Lock, Minus, Plus } from "lucide-react";

import {
  LEVEL_STEPS,
  PLAYER_RANGE,
  hasPlayerChoice,
  levelHelp,
  levelText,
  playersLabel,
  type LevelChoice,
  type MatchDraft,
} from "./createMatchModel";

function TypeCard({
  on,
  icon,
  title,
  sub,
  onPick,
}: {
  on: boolean;
  icon: React.ReactNode;
  title: string;
  sub: string;
  onPick: () => void;
}) {
  return (
    <button type="button" className={`nm-option${on ? " nm-option--picked" : ""}`} role="radio" aria-checked={on} onClick={onPick}>
      <span className={`nm-option__badge${on ? " nm-option__badge--again" : ""}`} aria-hidden="true">
        {icon}
      </span>
      <span className="nm-option__text">
        <span className="nm-option__title">{title}</span>
        <span className="nm-option__sub nm-option__sub--wrap">{sub}</span>
      </span>
      <span className={`nm-radio${on ? " nm-radio--on" : ""}`} aria-hidden="true">
        {on ? <Check size={14} /> : null}
      </span>
    </button>
  );
}

/**
 * Step 4 "Who can join?": open or private; for open matches, the level (around the host's,
 * any, or a custom range). Dingles and round robins also set how many play (3–16).
 */
export function StepWho({
  draft,
  hostLevel,
  onChange,
}: {
  draft: MatchDraft;
  /** The host's level on the half-point scale, or null when they have none. */
  hostLevel: number | null;
  onChange: (patch: Partial<MatchDraft>) => void;
}) {
  const level = draft.level.mode === "around" && hostLevel === null ? ({ mode: "any" } as LevelChoice) : draft.level;
  const custom = level.mode === "custom" ? level : null;
  const setLevel = (next: LevelChoice) => onChange({ level: next });
  const count = draft.playerLimit;

  return (
    <div className="nm-when">
      {hasPlayerChoice(draft.format) ? (
        <div className="nm-group">
          <p className="nm-group__label">Players</p>
          <div className="nm-stepper">
            <button
              type="button"
              className="nm-stepper__btn"
              aria-label="One fewer player"
              disabled={count <= PLAYER_RANGE.min}
              onClick={() => onChange({ playerLimit: Math.max(PLAYER_RANGE.min, count - 1) })}
            >
              <Minus size={18} aria-hidden="true" />
            </button>
            <span className="nm-stepper__value" aria-live="polite">
              {playersLabel(count)}
            </span>
            <button
              type="button"
              className="nm-stepper__btn"
              aria-label="One more player"
              disabled={count >= PLAYER_RANGE.max}
              onClick={() => onChange({ playerLimit: Math.min(PLAYER_RANGE.max, count + 1) })}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className="nm-group" role="radiogroup" aria-label="Who can join">
        <TypeCard
          on={draft.type === "open"}
          icon={<Globe size={20} />}
          title="Open match"
          sub="Players around your level can find and join it"
          onPick={() => onChange({ type: "open" })}
        />
        <TypeCard
          on={draft.type === "private"}
          icon={<Lock size={20} />}
          title="Private match"
          sub="Only people you invite can join"
          onPick={() => onChange({ type: "private" })}
        />
      </div>

      {draft.type === "open" ? (
        <div className="nm-group">
          <p className="nm-group__label">Level</p>
          <div className="nm-seg" role="group" aria-label="Level">
            {hostLevel !== null ? (
              <button
                type="button"
                className={`nm-seg__btn${level.mode === "around" ? " nm-seg__btn--on" : ""}`}
                aria-pressed={level.mode === "around"}
                onClick={() => setLevel({ mode: "around" })}
              >
                Around {levelText(hostLevel)}
              </button>
            ) : null}
            <button
              type="button"
              className={`nm-seg__btn${level.mode === "any" ? " nm-seg__btn--on" : ""}`}
              aria-pressed={level.mode === "any"}
              onClick={() => setLevel({ mode: "any" })}
            >
              Any level
            </button>
            <button
              type="button"
              className={`nm-seg__btn${level.mode === "custom" ? " nm-seg__btn--on" : ""}`}
              aria-pressed={level.mode === "custom"}
              onClick={() => {
                const base = hostLevel ?? 3.5;
                setLevel({ mode: "custom", min: Math.max(1.5, base - 0.5), max: Math.min(7, base + 0.5) });
              }}
            >
              Custom
            </button>
          </div>
          {custom ? (
            <div className="nm-range">
              <label className="nm-range__field">
                <span>From</span>
                <select value={custom.min} onChange={(event) => setLevel({ ...custom, min: Number(event.target.value) })}>
                  {LEVEL_STEPS.map((step) => (
                    <option key={step} value={step}>
                      {levelText(step)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="nm-range__field">
                <span>To</span>
                <select value={custom.max} onChange={(event) => setLevel({ ...custom, max: Number(event.target.value) })}>
                  {LEVEL_STEPS.map((step) => (
                    <option key={step} value={step}>
                      {levelText(step)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
          <p className="nm-help">{levelHelp(level, hostLevel)}</p>
        </div>
      ) : (
        <p className="nm-help">You'll pick who to invite next.</p>
      )}
    </div>
  );
}
