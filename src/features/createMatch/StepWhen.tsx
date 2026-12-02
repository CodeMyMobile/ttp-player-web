import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";

import { getWeather } from "../../api/weather";
import { WeatherIcon } from "../../components/homeV3/WeatherIcon";
import { getStoredAuthToken } from "../../services/authToken";
import { getStoredLocation } from "../../utils/userLocation";
import { matchWeatherLine, matchWeatherPlan, type MatchWeatherLine } from "../matchDetails/matchDetailsModel";
import {
  DURATIONS,
  MAX_TIME_OPTIONS,
  dayStrip,
  durationLabel,
  hasDuplicateTimes,
  isAhead,
  parseDateKey,
  shortClock,
  timeChipLabel,
  timeSlots,
  toDateKey,
  whenLine,
  type MatchDraft,
  type TimeChoice,
} from "./createMatchModel";

const SLOT_PX = 40;
const SLOTS = timeSlots();
const fullClock = (time: string) => shortClock(time).replace(/^(\d+) /, "$1:00 ");

/** The start time as a wheel: 30-minute slots that snap to the middle; arrows step it. */
function TimeWheel({ value, label, onChange }: { value: string; label: string; onChange: (time: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const index = Math.max(0, SLOTS.indexOf(value));

  // Keep the wheel on the value when it changes from outside (another option, the keyboard).
  useEffect(() => {
    const wheel = ref.current;
    if (wheel && Math.round(wheel.scrollTop / SLOT_PX) !== index) wheel.scrollTop = index * SLOT_PX;
  }, [index]);
  useEffect(() => () => {
    if (settle.current) clearTimeout(settle.current);
  }, []);

  const onScroll = () => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const wheel = ref.current;
      if (!wheel) return;
      const next = SLOTS[Math.min(SLOTS.length - 1, Math.max(0, Math.round(wheel.scrollTop / SLOT_PX)))];
      if (next !== value) onChange(next);
    }, 120);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    onChange(SLOTS[Math.min(SLOTS.length - 1, Math.max(0, index + step))]);
  };

  return (
    <div className="nm-wheel">
      <span className="nm-wheel__band" aria-hidden="true" />
      <div
        ref={ref}
        className="nm-wheel__scroll"
        role="listbox"
        aria-label={label}
        aria-activedescendant={`nm-slot-${value}`}
        tabIndex={0}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
      >
        {SLOTS.map((slot, position) => {
          const away = Math.abs(position - index);
          return (
            <span
              key={slot}
              id={`nm-slot-${slot}`}
              role="option"
              aria-selected={slot === value}
              className={`nm-wheel__slot${slot === value ? " nm-wheel__slot--on" : away >= 3 ? " nm-wheel__slot--far" : ""}`}
              onClick={() => onChange(slot)}
            >
              {fullClock(slot)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** The forecast for the first option, at the chosen court (else where the player is): "☀ 66°". */
function ForecastNote({ choice, place }: { choice: TimeChoice; place: { latitude: number | null; longitude: number | null } | null }) {
  const here = place?.latitude != null && place?.longitude != null ? { latitude: place.latitude, longitude: place.longitude } : getStoredLocation();
  const start = parseDateKey(choice.date);
  const [hour, minute] = choice.time.split(":").map(Number);
  start.setHours(hour || 0, minute || 0);
  const plan = matchWeatherPlan({ start_date_time: start.toISOString(), latitude: here?.latitude, longitude: here?.longitude });
  const key = plan.kind === "ask" ? `${plan.lat},${plan.lng},${plan.at}` : "";
  const [state, setState] = useState<{ key: string; line: MatchWeatherLine | null }>({ key: "", line: null });

  useEffect(() => {
    if (plan.kind !== "ask") return undefined;
    const controller = new AbortController();
    getWeather({ lat: plan.lat, lng: plan.lng, at: plan.at, token: getStoredAuthToken() ?? undefined, signal: controller.signal })
      .then((response) => setState({ key, line: matchWeatherLine(response?.forecast) }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, line: null });
      });
    return () => controller.abort();
    // The key stands for the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const line = state.key === key ? state.line : null;
  if (!line) return null;
  const temperature = line.text.match(/^-?\d+°/)?.[0] ?? line.text;
  return (
    <>
      {" · "}
      <span className={`nm-forecast${line.warm ? " nm-forecast--warm" : ""}`} title={line.text}>
        {line.icon ? <WeatherIcon kind={line.icon} /> : null}
        {temperature}
      </span>
    </>
  );
}

/** When the time is wrong, why (shown above Next, which it disables). */
export const whenProblem = (times: TimeChoice[], now = new Date()) => {
  if (!times.length) return "Pick a day and time.";
  if (times.some((choice) => !isAhead(choice, now))) return times.length > 1 ? "One of the options has already passed." : "That time has already passed.";
  if (hasDuplicateTimes(times)) return "Two options are the same day and time.";
  return null;
};

/**
 * Step 2 "When?": a day (today + 6, or a later date), a start time on the wheel, and how long.
 * "+ Add option" gives players up to 3 times to pick from; the first pick locks it in.
 */
export function StepWhen({
  draft,
  editing,
  onEditing,
  onChange,
  single = false,
}: {
  draft: MatchDraft;
  editing: number;
  onEditing: (index: number) => void;
  onChange: (patch: Partial<MatchDraft>) => void;
  /** One time and no length (a league match): no "+ Add another time option", no How long. */
  single?: boolean;
}) {
  const times = draft.times;
  const current = times[editing] ?? times[0];
  const strip = dayStrip();
  const multi = times.length > 1;
  const later = current && !strip.some((day) => day.date === current.date) ? current.date : null;

  if (!current) return null;

  const setCurrent = (patch: Partial<TimeChoice>) =>
    onChange({ times: times.map((choice, position) => (position === editing ? { ...choice, ...patch } : choice)) });
  const addOption = () => {
    // The new one starts a day after the one being edited, at the same time.
    const day = parseDateKey(current.date);
    day.setDate(day.getDate() + 1);
    onChange({ times: [...times, { date: toDateKey(day), time: current.time }] });
    onEditing(times.length);
  };
  const removeOption = (position: number) => {
    onChange({ times: times.filter((_, at) => at !== position) });
    onEditing(Math.max(0, editing >= position ? editing - 1 : editing));
  };

  return (
    <div className={`nm-when${multi ? " nm-when--multi" : ""}`}>
      {multi ? (
        <div className="nm-options">
          <p className="nm-options__note">
            Players pick the option that works. <strong>The first pick locks it in.</strong>
          </p>
          <div className="nm-options__chips">
            {times.map((choice, position) => {
              const label = timeChipLabel(choice);
              return (
                <span key={`${choice.date}-${position}`} className={`nm-chip${position === editing ? " nm-chip--on" : ""}`}>
                  <button type="button" className="nm-chip__main" onClick={() => onEditing(position)} aria-pressed={position === editing}>
                    {label}
                  </button>
                  <button type="button" className="nm-chip__remove" onClick={() => removeOption(position)} aria-label={`Remove ${label}`}>
                    <X size={14} aria-hidden="true" />
                  </button>
                </span>
              );
            })}
            {times.length < MAX_TIME_OPTIONS ? (
              <button type="button" className="nm-chip-add" onClick={addOption}>
                + Add option
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      {multi ? <p className="nm-group__label nm-when__editing">Editing option {editing + 1}</p> : null}

      <div className="nm-days" role="group" aria-label="Day">
        {strip.map((day) => {
          const on = day.date === current.date;
          const other = !on && times.some((choice) => choice.date === day.date);
          return (
            <button
              key={day.date}
              type="button"
              className={`nm-day${on ? " nm-day--on" : other ? " nm-day--other" : ""}`}
              aria-pressed={on}
              aria-label={parseDateKey(day.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              onClick={() => setCurrent({ date: day.date })}
            >
              <span className="nm-day__label">{day.label}</span>
              <span className="nm-day__num">{day.day}</span>
            </button>
          );
        })}
      </div>
      <label className={`nm-later${later ? " nm-later--on" : ""}`}>
        {later ? `Later date: ${parseDateKey(later).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}` : "Later date"}
        <input
          type="date"
          className="nm-later__input"
          min={strip[0].date}
          value={current.date}
          onChange={(event) => {
            if (event.target.value) setCurrent({ date: event.target.value });
          }}
        />
      </label>

      <div className="nm-group">
        {multi ? null : <p className="nm-group__label">Start time</p>}
        <TimeWheel value={current.time} label={multi ? `Start time for option ${editing + 1}` : "Start time"} onChange={(time) => setCurrent({ time })} />
      </div>

      {single ? null : (
        <div className="nm-group">
          <p className="nm-group__label">How long?</p>
          <div className="nm-seg" role="group" aria-label="How long">
            {DURATIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className={`nm-seg__btn${draft.durationMinutes === minutes ? " nm-seg__btn--on" : ""}`}
                aria-pressed={draft.durationMinutes === minutes}
                onClick={() => onChange({ durationMinutes: minutes })}
              >
                {durationLabel(minutes)}
              </button>
            ))}
          </div>
        </div>
      )}

      {multi || single ? null : (
        <button type="button" className="nm-chip-add nm-when__add" onClick={addOption}>
          + Add another time option
        </button>
      )}
    </div>
  );
}

/** The When step's footer line: the time and forecast, or how long every option is. */
export function WhenSummary({ draft }: { draft: MatchDraft }) {
  const times = draft.times;
  if (!times.length) return null;
  if (times.length > 1) {
    const length = durationLabel(draft.durationMinutes).replace(/h$/, " hours").replace(/^1 hours$/, "1 hour").replace(/m$/, " minutes");
    return <p className="nm-footer__line">{times.length === 2 ? `Both options are ${length}` : `All ${times.length} options are ${length}`}</p>;
  }
  return (
    <p className="nm-footer__line">
      {whenLine(times[0], draft.durationMinutes)}
      <ForecastNote choice={times[0]} place={draft.places[0] ?? null} />
    </p>
  );
}
