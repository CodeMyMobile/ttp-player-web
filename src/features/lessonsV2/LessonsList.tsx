import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Clock, ExternalLink, Gift, MapPin, SlidersHorizontal, Target, X } from "lucide-react";

import { Avatar } from "../../components/Avatar";
import { WeatherIcon } from "../../components/homeV3/WeatherIcon";
import { weatherView } from "../../components/homeV3/weatherModel";
import { getLessonClasses, type LessonClass, type LessonClassList } from "../../api/lessonClasses";
import { patchPlayerPersonalDetails } from "../../api/playerProfile";
import { recordExternalLessonClick } from "../../api/playerHome";
import { getStoredAuthToken } from "../../services/authToken";
import { storeUpdatedProfile } from "../ratingQuiz/storedRating";
import { getStoredLocation } from "../../utils/userLocation";
import { lessonClassPath } from "../../utils/lessonsPaths";
import {
  LEVEL_CHOICES,
  LEVEL_PROMPT_KEY,
  applyFilters,
  byCoach,
  cheapestPackPerClass,
  classCount,
  coachChips,
  coachLine,
  dayHeading,
  dayStrip,
  dollars,
  externalHref,
  filtersToSearch,
  formatLevel,
  groupClasses,
  levelBadge,
  levelPromptSnoozed,
  levelRange,
  moreFilterCount,
  nextDayFor,
  onDay,
  parkNames,
  parseFilters,
  pointsWorth,
  spotsLabel,
  timeRange,
  venueLine,
  weekdayName,
  type ListFilters,
} from "./lessonsListModel";
import "./LessonsList.css";

type Load = { status: "loading" } | { status: "error" } | { status: "ready"; data: LessonClassList };

const readSnooze = () => {
  try {
    return levelPromptSnoozed(window.localStorage.getItem(LEVEL_PROMPT_KEY));
  } catch {
    return false;
  }
};

/** "· ☀ 64°" after a class's time, within the forecast window only (the API sends nothing beyond it). */
function CardWeather({ lesson }: { lesson: LessonClass }) {
  const view = weatherView(lesson.weather);
  const temperature = lesson.weather?.temperature_f;
  if (!view || temperature === null || temperature === undefined) return null;
  return (
    <span className="lv2-card__weather">
      <span aria-hidden="true">·</span>
      {view.icon ? (
        <span className="lv2-card__weather-icon" aria-hidden="true">
          <WeatherIcon kind={view.icon} />
        </span>
      ) : null}
      <span>{Math.round(temperature)}°</span>
    </span>
  );
}

/** Opens another provider's booking page, and logs the click as the old Group lessons page did. */
const openExternal = (lesson: LessonClass) => {
  const token = getStoredAuthToken();
  const url = lesson.external?.url;
  if (!token || !url) return;
  recordExternalLessonClick({
    token,
    lessonId: lesson.id,
    clickPayload: { device_type: "web", metadata: { component: "LessonsList", clickedUrl: url } },
  }).catch(() => undefined);
};

function CardTop({ lesson }: { lesson: LessonClass }) {
  return (
    <>
      <div className="lv2-card__top">
        <Avatar name={lesson.coach.name || lesson.title} src={lesson.coach.photo_url} id={lesson.coach.id || lesson.id} size={44} decorative />
        <span className="lv2-card__names">
          <span className="lv2-card__title">{lesson.title}</span>
          {coachLine(lesson) ? <span className="lv2-card__coach">{coachLine(lesson)}</span> : null}
        </span>
        <span className="lv2-badge">{levelBadge(lesson.level)}</span>
      </div>
      <div className="lv2-card__facts">
        <span className="lv2-card__fact">
          <Clock className="lv2-card__fact-icon" aria-hidden="true" />
          {timeRange(lesson.starts_at, lesson.ends_at)}
          <CardWeather lesson={lesson} />
        </span>
        {venueLine(lesson) ? (
          <span className="lv2-card__fact">
            <MapPin className="lv2-card__fact-icon" aria-hidden="true" />
            {venueLine(lesson)}
          </span>
        ) : null}
      </div>
    </>
  );
}

function ClassCard({ lesson }: { lesson: LessonClass }) {
  const spots = spotsLabel(lesson);
  const price = dollars(lesson.price_cents);
  const pack = dollars(lesson.pack_from_per_class_cents);
  // Another provider's class: booked on their site.
  const externalLink = lesson.kind === "external" ? externalHref(lesson.external?.url) : null;
  if (lesson.kind === "external" && externalLink) {
    return (
      <a className="lv2-card" href={externalLink} target="_blank" rel="noopener noreferrer" onClick={() => openExternal(lesson)}>
        <CardTop lesson={lesson} />
        <div className="lv2-card__foot">
          <span className="lv2-card__spots lv2-card__spots--external">Booked on {lesson.coach.name ? `${lesson.coach.name}'s` : "the provider's"} site</span>
          <span className="lv2-card__spacer" />
          <span className="lv2-card__external">
            Book
            <ExternalLink aria-hidden="true" />
          </span>
        </div>
      </a>
    );
  }
  return (
    <Link className="lv2-card" to={lessonClassPath(lesson.id)}>
      <CardTop lesson={lesson} />
      <div className="lv2-card__foot">
        {lesson.booked_by_me ? (
          <span className="lv2-card__spots lv2-card__spots--booked">You&apos;re booked</span>
        ) : spots ? (
          <span className={`lv2-card__spots lv2-card__spots--${spots.tone}`}>{spots.text}</span>
        ) : null}
        <span className="lv2-card__spacer" />
        {price ? (
          <span className="lv2-card__price">
            <span className="lv2-card__amount">{price}</span>
            {pack ? <span className="lv2-card__pack">{pack} with a pack</span> : null}
          </span>
        ) : null}
      </div>
    </Link>
  );
}

function LevelPrompt({ onSaved, onDismiss }: { onSaved: () => void; onDismiss: () => void }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");

  const save = async (level: number) => {
    const token = getStoredAuthToken();
    if (!token || saving !== null) return;
    setSaving(level);
    setError("");
    try {
      const details = await patchPlayerPersonalDetails({ token, body: { usta_rating: level } });
      storeUpdatedProfile(details);
      onSaved();
    } catch {
      setError("That didn't save. Try again.");
      setSaving(null);
    }
  };

  return (
    <section className="lv2-level" aria-labelledby="lv2-level-title">
      <button type="button" className="lv2-level__close" onClick={onDismiss} aria-label="Not now">
        <X aria-hidden="true" />
      </button>
      <h2 id="lv2-level-title" className="lv2-level__title">
        What&apos;s your level?
      </h2>
      <p className="lv2-level__body">Set it once and we&apos;ll show classes that fit you.</p>
      {open ? (
        <>
          <div className="lv2-level__choices" role="group" aria-label="Your level (NTRP)">
            {LEVEL_CHOICES.map((level) => (
              <button key={level} type="button" className="lv2-level__choice" onClick={() => save(level)} disabled={saving !== null}>
                {saving === level ? "…" : formatLevel(level)}
              </button>
            ))}
          </div>
          <Link className="lv2-level__quiz" to="/rating-quiz?from=lessons">
            Not sure? Help me choose
          </Link>
          {error ? (
            <p className="lv2-level__error" role="alert">
              {error}
            </p>
          ) : null}
        </>
      ) : (
        <button type="button" className="lv2-level__set" onClick={() => setOpen(true)}>
          Set my level
        </button>
      )}
    </section>
  );
}

const PRICE_CHOICES = [30, 40, 50];

function MoreSheet({
  filters,
  parks,
  onApply,
  onClose,
}: {
  filters: ListFilters;
  parks: string[];
  onApply: (next: Partial<ListFilters>) => void;
  onClose: () => void;
}) {
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice);
  const [format, setFormat] = useState(filters.format);
  const [park, setPark] = useState(filters.park);
  const doneRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    doneRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const choice = (selected: boolean) => `lv2-choice${selected ? " is-on" : ""}`;

  return (
    <div className="lv2-sheet" role="presentation" onClick={onClose}>
      <div className="lv2-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="lv2-more-title" onClick={(event) => event.stopPropagation()}>
        <div className="lv2-sheet__head">
          <h2 id="lv2-more-title" className="lv2-sheet__title">
            More filters
          </h2>
          <button
            type="button"
            className="lv2-sheet__clear"
            onClick={() => {
              setMaxPrice(null);
              setFormat(null);
              setPark(null);
            }}
          >
            Clear
          </button>
        </div>
        <fieldset className="lv2-sheet__group">
          <legend>Price</legend>
          <div className="lv2-sheet__choices">
            <button type="button" className={choice(maxPrice === null)} aria-pressed={maxPrice === null} onClick={() => setMaxPrice(null)}>
              Any
            </button>
            {PRICE_CHOICES.map((price) => (
              <button key={price} type="button" className={choice(maxPrice === price)} aria-pressed={maxPrice === price} onClick={() => setMaxPrice(price)}>
                Up to ${price}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="lv2-sheet__group">
          <legend>Format</legend>
          <div className="lv2-sheet__choices">
            <button type="button" className={choice(format === null)} aria-pressed={format === null} onClick={() => setFormat(null)}>
              Any
            </button>
            <button type="button" className={choice(format === "open")} aria-pressed={format === "open"} onClick={() => setFormat("open")}>
              Open to all
            </button>
            <button type="button" className={choice(format === "restricted")} aria-pressed={format === "restricted"} onClick={() => setFormat("restricted")}>
              Level-restricted
            </button>
          </div>
        </fieldset>
        {parks.length > 1 ? (
          <fieldset className="lv2-sheet__group">
            <legend>Park</legend>
            <div className="lv2-sheet__choices">
              <button type="button" className={choice(park === null)} aria-pressed={park === null} onClick={() => setPark(null)}>
                Any park
              </button>
              {parks.map((name) => (
                <button key={name} type="button" className={choice(park === name)} aria-pressed={park === name} onClick={() => setPark(name)}>
                  {name}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}
        <button
          ref={doneRef}
          type="button"
          className="lv2-sheet__done"
          onClick={() => {
            onApply({ maxPrice, format, park });
            onClose();
          }}
        >
          Show classes
        </button>
      </div>
    </div>
  );
}

/**
 * The class list for /lessons (from Home) and Play's Lessons tab: the sticky filter bar (day
 * strip, coach chips, level, nearby, more), then the classes grouped by day, or by part of the
 * day when one day is picked. Filters live in the URL so a shared link opens the same view.
 */
export function LessonsList({ searchOpen = false, onCloseSearch }: { searchOpen?: boolean; onCloseSearch?: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const filters = useMemo(() => parseFilters(location.search), [location.search]);
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [snoozed, setSnoozed] = useState(readSnooze);
  const position = useMemo(() => getStoredLocation(), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));
    getLessonClasses({ token: getStoredAuthToken(), lat: position?.latitude, lng: position?.longitude, signal: controller.signal })
      .then((data) => setLoad({ status: "ready", data }))
      .catch((error) => {
        if (error?.name !== "AbortError") setLoad({ status: "error" });
      });
    return () => controller.abort();
  }, [position, reloadKey]);

  // A day picked from a shared link may be off the edge of the strip: bring it into view.
  const daysRef = useRef<HTMLDivElement>(null);
  const ready = load.status === "ready";
  useEffect(() => {
    const strip = daysRef.current;
    const chip = strip?.querySelector<HTMLElement>(".lv2-day.is-on");
    if (!strip || !chip) return;
    const left = chip.offsetLeft - strip.offsetLeft;
    if (left + chip.offsetWidth > strip.scrollLeft + strip.clientWidth || left < strip.scrollLeft) {
      strip.scrollLeft = Math.max(left - 16, 0);
    }
  }, [filters.day, ready]);

  const setFilters = useCallback(
    (next: Partial<ListFilters>) => {
      const search = filtersToSearch({ ...filters, ...next });
      navigate({ pathname: location.pathname, search: search ? `?${search}` : "" }, { replace: true });
    },
    [filters, location.pathname, navigate],
  );

  const data = load.status === "ready" ? load.data : null;
  const viewerLevel = data?.viewer?.level ?? null;
  const range = levelRange(viewerLevel);
  const levelOn = Boolean(range) && !filters.allLevels;
  const classes = data?.classes ?? [];
  const filtered = useMemo(() => applyFilters(classes, filters, range), [classes, filters, range]);
  const days = useMemo(() => (data ? dayStrip(byCoach(filtered, filters.coach), data.today) : []), [data, filtered, filters.coach]);
  // Ordered by classes over the two weeks, so picking a day doesn't reshuffle them; a coach with
  // nothing that day drops out.
  const allCoaches = useMemo(() => coachChips(filtered), [filtered]);
  const coaches = useMemo(() => {
    const onThatDay = new Set(coachChips(onDay(filtered, filters.day)).map((chip) => chip.key));
    return allCoaches.filter((chip) => onThatDay.has(chip.key));
  }, [allCoaches, filtered, filters.day]);
  const shown = useMemo(() => byCoach(onDay(filtered, filters.day), filters.coach), [filtered, filters.day, filters.coach]);
  const groups = useMemo(() => groupClasses(shown, filters.day), [shown, filters.day]);
  const packFrom = cheapestPackPerClass(shown);
  const parks = useMemo(() => parkNames(classes), [classes]);
  const extraCount = moreFilterCount(filters);
  const coachChip = filters.coach ? allCoaches.find((chip) => chip.key === filters.coach) ?? null : null;
  // A coach picked from the URL but with no classes on the chosen day still shows, selected.
  const coachList = coachChip && !coaches.some((chip) => chip.key === coachChip.key) ? [coachChip, ...coaches] : coaches;
  const showLevelPrompt = Boolean(data?.viewer) && viewerLevel === null && !snoozed;

  const dismissLevelPrompt = () => {
    try {
      window.localStorage.setItem(LEVEL_PROMPT_KEY, String(Date.now()));
    } catch {
      // Storage blocked: it's hidden for now and may come back next time.
    }
    setSnoozed(true);
  };

  const emptyMessage = () => {
    const coachName = coachChip?.firstName;
    const dayName = filters.day ? weekdayName(filters.day) : null;
    if (coachName && dayName) return `No classes on ${dayName} with ${coachName}`;
    if (dayName) return `No classes on ${dayName}`;
    if (coachName) return `No classes with ${coachName} in the next two weeks`;
    return "No classes match these filters";
  };

  return (
    <div className="lv2">
      <div className="lv2-filters">
        {searchOpen ? (
          <div className="lv2-search">
            <input
              className="lv2-search__input"
              type="search"
              placeholder="Search classes, coaches, parks"
              aria-label="Search lessons"
              value={filters.query}
              autoFocus
              onChange={(event) => setFilters({ query: event.target.value })}
            />
            <button
              type="button"
              className="lv2-search__close"
              onClick={() => {
                setFilters({ query: "" });
                onCloseSearch?.();
              }}
            >
              Cancel
            </button>
          </div>
        ) : null}
        <div className="lv2-days" role="group" aria-label="Day" ref={daysRef}>
          <button
            type="button"
            className={`lv2-day${filters.day === null ? " is-on" : ""}`}
            aria-pressed={filters.day === null}
            onClick={() => setFilters({ day: null })}
          >
            <span className="lv2-day__label">All</span>
            <span className="lv2-day__num">Week</span>
            <span className="lv2-day__count">{classCount(byCoach(filtered, filters.coach).length)}</span>
          </button>
          {days.map((day) => (
            <button
              key={day.date}
              type="button"
              className={`lv2-day${filters.day === day.date ? " is-on" : ""}`}
              aria-pressed={filters.day === day.date}
              disabled={day.count === 0 && filters.day !== day.date}
              onClick={() => setFilters({ day: day.date })}
              aria-label={`${day.label === "Today" ? "Today" : dayHeading(day.date)}, ${classCount(day.count)}`}
            >
              <span className="lv2-day__label">{day.label}</span>
              <span className="lv2-day__num">{day.dayOfMonth}</span>
              <span className="lv2-day__count">{classCount(day.count)}</span>
            </button>
          ))}
        </div>
        <div className="lv2-coaches" role="group" aria-label="Coach">
          <button
            type="button"
            className={`lv2-coach lv2-coach--all${filters.coach === null ? " is-on" : ""}`}
            aria-pressed={filters.coach === null}
            onClick={() => setFilters({ coach: null })}
          >
            All coaches
          </button>
          {coachList.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className={`lv2-coach${filters.coach === chip.key ? " is-on" : ""}`}
              aria-pressed={filters.coach === chip.key}
              onClick={() => setFilters({ coach: filters.coach === chip.key ? null : chip.key })}
            >
              <Avatar name={chip.name} src={chip.photoUrl} size={28} decorative />
              {chip.firstName}
            </button>
          ))}
        </div>
        <div className="lv2-chips">
          {range ? (
            <button type="button" className={`lv2-chip${levelOn ? " is-on" : ""}`} aria-pressed={levelOn} onClick={() => setFilters({ allLevels: levelOn })}>
              <Target className="lv2-chip__icon" aria-hidden="true" />
              {levelOn ? `Your level · ${range.label}` : "All levels"}
            </button>
          ) : (
            <span className="lv2-chip lv2-chip--static">All levels</span>
          )}
          {position ? (
            <button type="button" className={`lv2-chip lv2-chip--toggle${filters.nearby ? " is-on" : ""}`} aria-pressed={filters.nearby} onClick={() => setFilters({ nearby: !filters.nearby })}>
              Nearby
            </button>
          ) : null}
          <span className="lv2-chips__spacer" />
          <button type="button" className="lv2-more" onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
            <SlidersHorizontal className="lv2-chip__icon" aria-hidden="true" />
            More{extraCount ? ` · ${extraCount}` : ""}
          </button>
        </div>
      </div>

      <div className="lv2-body">
        {showLevelPrompt ? (
          <LevelPrompt
            onDismiss={dismissLevelPrompt}
            onSaved={() => {
              setSnoozed(true);
              setReloadKey((key) => key + 1);
            }}
          />
        ) : null}

        {load.status === "loading" ? (
          <p className="lv2-note" role="status">
            Loading classes…
          </p>
        ) : null}
        {load.status === "error" ? (
          <div className="lv2-empty" role="alert">
            <p className="lv2-empty__title">Couldn&apos;t load classes</p>
            <button type="button" className="lv2-empty__action" onClick={() => setReloadKey((key) => key + 1)}>
              Try again
            </button>
          </div>
        ) : null}

        {data && groups.length === 0 ? (
          <div className="lv2-empty">
            <p className="lv2-empty__title">{emptyMessage()}</p>
            <div className="lv2-empty__actions">
              {filters.coach && coachChip && nextDayFor(filtered, filters.coach) ? (
                <button type="button" className="lv2-empty__action" onClick={() => setFilters({ day: nextDayFor(filtered, filters.coach as string) })}>
                  See {coachChip.firstName}&apos;s next class
                </button>
              ) : null}
              {filters.coach && filters.day ? (
                <button type="button" className="lv2-empty__action" onClick={() => setFilters({ coach: null })}>
                  See all coaches that day
                </button>
              ) : null}
              {!filters.allLevels && range ? (
                <button type="button" className="lv2-empty__action" onClick={() => setFilters({ allLevels: true })}>
                  Show all levels
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {groups.map((group, index) => (
          <div key={group.key} className="lv2-group-wrap">
            <section className="lv2-group" aria-label={group.heading}>
              <h2 className="lv2-group__heading">
                {group.heading}
                <span className="lv2-group__count"> · {classCount(group.classes.length)}</span>
              </h2>
              {group.classes.map((lesson) => (
                <ClassCard key={`${lesson.kind || "class"}-${lesson.id}`} lesson={lesson} />
              ))}
            </section>
            {/* Between groups, not at the top: after the first one, or after the only one. */}
            {index === 0 && packFrom ? (
              <div className="lv2-packs">
                <span className="lv2-packs__icon" aria-hidden="true">
                  <Gift />
                </span>
                <span className="lv2-packs__text">
                  <span className="lv2-packs__title">Class packs: from {dollars(packFrom)} a class</span>
                  {data?.pack_reward ? (
                    <span className="lv2-packs__sub">
                      Plus up to {pointsWorth(data.pack_reward.max_points, data.pack_reward.max_credit_cents, data.pack_reward.shop_name)}
                    </span>
                  ) : null}
                </span>
              </div>
            ) : null}
          </div>
        ))}

        {data && filters.day && groups.length > 0 ? (
          <p className="lv2-note">
            Showing {weekdayName(filters.day)} ·{" "}
            <button type="button" className="lv2-note__link" onClick={() => setFilters({ day: null })}>
              See the whole week
            </button>
          </p>
        ) : null}
      </div>

      {moreOpen ? <MoreSheet filters={filters} parks={parks} onApply={setFilters} onClose={() => setMoreOpen(false)} /> : null}
    </div>
  );
}
