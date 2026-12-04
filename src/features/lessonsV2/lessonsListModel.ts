/**
 * The Lessons list (VITE_LESSONS_V2, docs/Lessons.dc.html): filters kept in the URL, the level
 * rule, the day strip, coach chips, grouping and the words on each card. No React here.
 */
import type { ClassLevel, LessonClass } from "../../api/lessonClasses";

// ─── Filters (in the URL: /lessons?day=2026-12-05&coach=paul&level=all) ───

export interface ListFilters {
  /** A venue date, or null for the whole two weeks. */
  day: string | null;
  /** A coach's slug, or their id when they have none. */
  coach: string | null;
  /** True: every level, not just the player's. */
  allLevels: boolean;
  nearby: boolean;
  /** "More": the most a class may cost, in dollars. */
  maxPrice: number | null;
  format: "open" | "restricted" | null;
  park: string | null;
  query: string;
}

export const EMPTY_FILTERS: ListFilters = {
  day: null,
  coach: null,
  allLevels: false,
  nearby: false,
  maxPrice: null,
  format: null,
  park: null,
  query: "",
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const parseFilters = (search: string): ListFilters => {
  const params = new URLSearchParams(search);
  const day = params.get("day");
  const price = Number(params.get("price"));
  const format = params.get("format");
  return {
    day: day && DATE.test(day) ? day : null,
    coach: params.get("coach") || null,
    allLevels: params.get("level") === "all",
    nearby: params.get("near") === "1",
    maxPrice: Number.isFinite(price) && price > 0 ? price : null,
    format: format === "open" || format === "restricted" ? format : null,
    park: params.get("park") || null,
    query: (params.get("q") || "").slice(0, 60),
  };
};

/** The filters as a query string, leaving out anything at its default. */
export const filtersToSearch = (filters: ListFilters): string => {
  const params = new URLSearchParams();
  if (filters.day) params.set("day", filters.day);
  if (filters.coach) params.set("coach", filters.coach);
  if (filters.allLevels) params.set("level", "all");
  if (filters.nearby) params.set("near", "1");
  if (filters.maxPrice) params.set("price", String(filters.maxPrice));
  if (filters.format) params.set("format", filters.format);
  if (filters.park) params.set("park", filters.park);
  if (filters.query.trim()) params.set("q", filters.query.trim());
  return params.toString();
};

export const moreFilterCount = (filters: ListFilters): number =>
  [filters.maxPrice, filters.format, filters.park].filter(Boolean).length;

// ─── Level ───

export const formatLevel = (value: number): string => value.toFixed(1);

/** The top of an open-ended band ("4.0+"), as the API's class page rule has it. */
export const OPEN_TOP = 7;

/** A player at L sees classes that reach into L ± 0.5: a 4.5 sees 4.0–5.0. */
export const levelRange = (level: number | null | undefined): { min: number; max: number; label: string } | null => {
  const value = Number(level);
  if (level === null || level === undefined || !Number.isFinite(value) || value <= 0) return null;
  const min = Math.max(value - 0.5, 1);
  const max = value + 0.5;
  return { min, max, label: `${formatLevel(min)}–${formatLevel(max)}` };
};

/**
 * Whether a class's level overlaps the player's range. A class with no level ("All levels")
 * always fits; "4.0+" arrives from the API as 4.0–7.0 and single values as min = max.
 */
export const classFitsRange = (level: ClassLevel | null, range: { min: number; max: number } | null): boolean => {
  if (!range || !level) return true;
  const min = Number(level.min);
  // "4.0+" comes from the API with no top (max null): open to 7.0.
  const max = level.max === null || level.max === undefined ? OPEN_TOP : Number(level.max);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return true;
  return min <= range.max && max >= range.min;
};

export const levelBadge = (level: ClassLevel | null): string => (level ? level.label : "All levels");

// ─── Filtering ───

export const NEARBY_MILES = 5;

export const coachKey = (lesson: LessonClass): string => lesson.coach.slug || String(lesson.coach.id);

const matchesQuery = (lesson: LessonClass, query: string): boolean => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [lesson.title, lesson.coach.name, lesson.venue.name].filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
};

/**
 * Everything but the day and coach: level (never hiding a class the player has booked),
 * nearby, "More" and search. The day strip and coach chips count from this.
 */
export const applyFilters = (
  classes: LessonClass[],
  filters: ListFilters,
  range: { min: number; max: number } | null,
): LessonClass[] =>
  classes.filter((lesson) => {
    if (!filters.allLevels && !lesson.booked_by_me && !classFitsRange(lesson.level, range)) return false;
    if (filters.nearby && !(lesson.venue.distance_miles !== null && lesson.venue.distance_miles <= NEARBY_MILES)) return false;
    if (filters.maxPrice && lesson.price_cents !== null && lesson.price_cents > filters.maxPrice * 100) return false;
    if (filters.format && lesson.format !== filters.format) return false;
    if (filters.park && lesson.venue.name !== filters.park) return false;
    return matchesQuery(lesson, filters.query);
  });

export const onDay = (classes: LessonClass[], day: string | null) =>
  day ? classes.filter((lesson) => lesson.date === day) : classes;

export const byCoach = (classes: LessonClass[], coach: string | null) =>
  coach ? classes.filter((lesson) => coachKey(lesson) === coach) : classes;

// ─── Day strip ───

export interface DayChip {
  date: string;
  /** "Today", "Fri". */
  label: string;
  /** "5". */
  dayOfMonth: string;
  count: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parseDate = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

const addDays = (date: string, days: number) => {
  const value = parseDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

/** The next `days` days from today, each with how many classes it has. */
export const dayStrip = (classes: LessonClass[], today: string, days = 14): DayChip[] =>
  Array.from({ length: days }, (_, index) => {
    const date = addDays(today, index);
    const value = parseDate(date);
    return {
      date,
      label: index === 0 ? "Today" : WEEKDAYS[value.getUTCDay()],
      dayOfMonth: String(value.getUTCDate()),
      count: classes.filter((lesson) => lesson.date === date).length,
    };
  });

export const classCount = (count: number) => (count === 0 ? "no classes" : count === 1 ? "1 class" : `${count} classes`);

/** "Sat Dec 5". */
export const dayHeading = (date: string): string => {
  const value = parseDate(date);
  return `${WEEKDAYS[value.getUTCDay()]} ${MONTHS[value.getUTCMonth()]} ${value.getUTCDate()}`;
};

/** "Saturday", for "Showing Saturday". */
export const weekdayName = (date: string): string =>
  ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][parseDate(date).getUTCDay()];

// ─── Coach chips ───

export interface CoachChip {
  key: string;
  name: string;
  firstName: string;
  photoUrl: string | null;
  count: number;
}

/** Each coach with classes, most classes first, then by name. */
export const coachChips = (classes: LessonClass[]): CoachChip[] => {
  const chips = new Map<string, CoachChip>();
  classes.forEach((lesson) => {
    const key = coachKey(lesson);
    const chip = chips.get(key);
    if (chip) chip.count += 1;
    else
      chips.set(key, {
        key,
        name: lesson.coach.name || "Coach",
        firstName: lesson.coach.first_name || (lesson.coach.name || "Coach").split(" ")[0],
        photoUrl: lesson.coach.photo_url,
        count: 1,
      });
  });
  return [...chips.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};

export const initials = (name: string | null | undefined): string =>
  String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "?";

// ─── Grouping ───

export interface ClassGroup {
  key: string;
  /** "Sat Dec 5", or "Sat Dec 5 · Morning" then "Afternoon" for one day. */
  heading: string;
  classes: LessonClass[];
}

const hourOf = (startsAt: string | null) => (startsAt ? Number(startsAt.slice(11, 13)) : 0);

export const partOfDay = (startsAt: string | null): "Morning" | "Afternoon" | "Evening" => {
  const hour = hourOf(startsAt);
  return hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
};

const byStart = (a: LessonClass, b: LessonClass) => String(a.starts_at).localeCompare(String(b.starts_at));

/** By day for the whole two weeks; by morning, afternoon and evening for one day. */
export const groupClasses = (classes: LessonClass[], day: string | null): ClassGroup[] => {
  const sorted = [...classes].sort(byStart);
  const groups: ClassGroup[] = [];
  sorted.forEach((lesson) => {
    const key = day ? partOfDay(lesson.starts_at) : lesson.date || "";
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.classes.push(lesson);
    else
      groups.push({
        key,
        heading: day ? (groups.length === 0 ? `${dayHeading(day)} · ${key}` : key) : key ? dayHeading(key) : "Later",
        classes: [lesson],
      });
  });
  return groups;
};

// ─── Card words ───

const clock = (wall: string) => {
  const hour = Number(wall.slice(11, 13));
  const minute = wall.slice(14, 16);
  return { time: `${hour % 12 || 12}:${minute}`, meridiem: hour < 12 ? "AM" : "PM" };
};

/** "8:00–9:00 AM", "11:30 AM–12:30 PM"; the start alone without an end. */
export const timeRange = (startsAt: string | null, endsAt: string | null): string => {
  if (!startsAt) return "";
  const start = clock(startsAt);
  if (!endsAt) return `${start.time} ${start.meridiem}`;
  const end = clock(endsAt);
  return start.meridiem === end.meridiem
    ? `${start.time}–${end.time} ${end.meridiem}`
    : `${start.time} ${start.meridiem}–${end.time} ${end.meridiem}`;
};

/** "$30", "$32.50". */
/** Garage points, points first and their worth second: "200 points at The Tennis Garage (worth $10)". */
export const pointsWorth = (points: number, creditCents: number, shopName: string): string => {
  const worth = dollars(creditCents);
  return `${points} points at ${shopName}${worth ? ` (worth ${worth})` : ""}`;
};

export const dollars = (cents: number | null | undefined): string | null => {
  if (cents === null || cents === undefined || !Number.isFinite(Number(cents))) return null;
  const value = Number(cents) / 100;
  return Number.isInteger(value) ? `$${value}` : `$${value.toFixed(2)}`;
};

/** "with Paul Cochrane · USPTA · PTR Elite". */
export const coachLine = (lesson: LessonClass): string =>
  [lesson.coach.name ? `with ${lesson.coach.name}` : null, ...lesson.coach.certifications.slice(0, 2)].filter(Boolean).join(" · ");

/** "Penmar · 0.4 mi": the park's name, never the street address. */
export const venueLine = (lesson: LessonClass): string =>
  [lesson.venue.name, lesson.venue.distance_miles !== null ? `${lesson.venue.distance_miles} mi` : null].filter(Boolean).join(" · ");

/** "6 spots left" (green), "2 spots left" (amber at 2 or fewer), "Waitlist" when full; nothing without a limit. */
export const spotsLabel = (lesson: LessonClass): { text: string; tone: "ok" | "low" } | null => {
  if (lesson.spots.full) return { text: "Waitlist", tone: "low" };
  const left = lesson.spots.left;
  if (left === null || left === undefined) return null;
  return { text: left === 1 ? "1 spot left" : `${left} spots left`, tone: left <= 2 ? "low" : "ok" };
};

/** The cheapest per-class pack price among these classes, for "Class packs: from $37 a class". */
export const cheapestPackPerClass = (classes: LessonClass[]): number | null => {
  const prices = classes.map((lesson) => lesson.pack_from_per_class_cents).filter((cents): cents is number => typeof cents === "number" && cents > 0);
  return prices.length ? Math.min(...prices) : null;
};

/** The parks in the list, for "More". */
export const parkNames = (classes: LessonClass[]): string[] =>
  [...new Set(classes.map((lesson) => lesson.venue.name).filter((name): name is string => Boolean(name)))].sort();

/** The first day this coach has a class, for "See Paul's next class". */
export const nextDayFor = (classes: LessonClass[], coach: string): string | null =>
  [...classes].sort(byStart).find((lesson) => coachKey(lesson) === coach)?.date ?? null;

// ─── "What's your level?" ───

export const LEVEL_PROMPT_KEY = "ttp_lessons_level_prompt_dismissed";
export const LEVEL_PROMPT_SNOOZE_DAYS = 30;

export const levelPromptSnoozed = (dismissedAt: string | null, now = Date.now()): boolean => {
  const at = Number(dismissedAt);
  return Number.isFinite(at) && at > 0 && now - at < LEVEL_PROMPT_SNOOZE_DAYS * 24 * 60 * 60 * 1000;
};

/** The NTRP levels the prompt offers. */
export const LEVEL_CHOICES = [2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5];

/**
 * Another provider's booking link as a safe href: http(s) only; one typed without a scheme
 * ("provider.com/book") gets https://, as the old Group lessons page did. Null for anything else.
 */
export const externalHref = (url: string | null | undefined): string | null => {
  const text = String(url || "").trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return null;
  return `https://${text}`;
};
