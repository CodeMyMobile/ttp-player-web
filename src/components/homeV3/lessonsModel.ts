// Home v3's "Lessons and coaches". Lessons: the classes that fit the player's level by the
// lessons page's own rule (matchLessonsToLevel: half a level below, a quarter above; classes
// with no level left out), soonest first. Coaches: the player's own coaches first, then the
// API's matched suggestions (POST /player/getchecklocation, already scored with level in it).
// No ranking beyond that yet. Pure, so it's tested.
import type { LevelMatchedLesson } from "../../features/leagueDashboard/levelMatchedLessons";
import { formatPlayerLevel, levelBandFromText } from "../../utils/groupLessonLevelFit";
import { levelMatch } from "../../utils/levelMatch";

export interface HomeLessonRow {
  id: string;
  /** "Today", "Fri 4" */
  day: string;
  /** "8:00 PM" */
  time: string;
  title: string;
  /** "4.0–5.0 · Coach Paul · $40" */
  detail: string;
  /** "Your level · 4.5" / "Near your level", then "Tennis Plan class" for our own. */
  tags: string[];
  path: string;
}

export interface HomeCoachRow {
  id: number;
  name: string;
  photoUrl: string | null;
  initials: string;
  /** "Your coach", or the API's first reason ("Matches your level"). */
  tag: string | null;
  /** "$90/hr", when known. */
  price: string | null;
  href: string;
}

const MAX_ROWS = 3;
const clean = (value: unknown): string => String(value ?? "").trim();

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Our own classes ("Tennis Plan class"): coach ids from VITE_TENNIS_PLAN_COACH_IDS ("12,40"). */
export const tennisPlanCoachIds = (value: unknown): Set<number> =>
  new Set(
    clean(value)
      .split(",")
      .map((part) => Number(part.trim()))
      .filter((id) => Number.isInteger(id) && id > 0),
  );

/**
 * A class's title for one line, and what was in brackets for the subline: "Liveball Intensive
 * (2h, curated 3.5-4.0 group)" -> { title: "Liveball Intensive", extra: "2h, curated 3.5-4.0 group" }.
 */
export const splitLessonTitle = (title: string): { title: string; extra: string | null } => {
  const match = title.match(/^(.*?)\s*\(([^)]*)\)\s*(.*)$/);
  if (!match) return { title: title.trim(), extra: null };
  const head = `${match[1]} ${match[3]}`.replace(/\s{2,}/g, " ").trim();
  const extra = match[2].trim();
  return head ? { title: head, extra: extra || null } : { title: title.trim(), extra: null };
};

export const homeLessonRows = (
  lessons: LevelMatchedLesson[],
  level: number | null,
  ownCoachIds: Set<number>,
  now: Date = new Date(),
): HomeLessonRow[] =>
  lessons.slice(0, MAX_ROWS).map((lesson) => {
    const fit = levelMatch(lesson.band ?? null, level);
    const tags = [
      fit === "exact" && level !== null ? `Your level · ${formatPlayerLevel(level)}` : fit === "near" ? "Near your level" : null,
      lesson.coachId && ownCoachIds.has(lesson.coachId) ? "Tennis Plan class" : null,
    ].filter((tag): tag is string => Boolean(tag));
    const { title, extra } = splitLessonTitle(lesson.title);
    // The class's level only when nothing else on the row says it: not in the title or its
    // bracket, and not already "Your level · 4.5".
    const levelShown = Boolean(levelBandFromText(lesson.title)) || fit === "exact";
    const startsAt = lesson.startsAt;
    const day = sameDay(startsAt, now)
      ? "Today"
      : `${startsAt.toLocaleDateString("en-US", { weekday: "short" })} ${startsAt.getDate()}`;
    return {
      id: lesson.id,
      day,
      time: startsAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      title,
      detail: [extra, levelShown ? null : lesson.levelPill, lesson.coachName, lesson.price ?? null].filter(Boolean).join(" · "),
      tags,
      path: lesson.path,
    };
  });

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

const nameOf = (record: Record<string, unknown>) =>
  clean(record.full_name) || clean(record.coach_name) || [clean(record.first_name ?? record.firstName), clean(record.last_name ?? record.lastName)].filter(Boolean).join(" ");

const photoOf = (record: Record<string, unknown>): string | null =>
  clean(record.profile_picture) || clean(record.profilePicture) || clean(record.image_url) || clean(record.photo_url) || null;

const coachIdOf = (record: Record<string, unknown>): number | null => {
  const id = Number(record.coach_id ?? record.id ?? record.user_id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const hourly = (record: Record<string, unknown>): string | null => {
  const pricing = (record.pricing as Record<string, unknown> | undefined) ?? {};
  const value = Number(pricing.private ?? record.price_private ?? record.hourly_rate);
  return Number.isFinite(value) && value > 0 ? `$${Math.round(value)}/hr` : null;
};

/** The player's own coaches first ("Your coach"), then suggestions not already theirs. */
export const homeCoachRows = (
  mine: Record<string, unknown>[],
  suggested: Record<string, unknown>[],
  max = MAX_ROWS,
): HomeCoachRow[] => {
  const rows: HomeCoachRow[] = [];
  const seen = new Set<number>();
  const add = (record: Record<string, unknown>, tag: string | null) => {
    const id = coachIdOf(record);
    const name = nameOf(record);
    if (id === null || !name || seen.has(id) || rows.length >= max) return;
    seen.add(id);
    rows.push({ id, name, photoUrl: photoOf(record), initials: initialsOf(name), tag, price: hourly(record), href: `/coaches/${id}` });
  };
  mine.forEach((record) => add(record, "Your coach"));
  suggested.forEach((record) => {
    const reasons = Array.isArray(record.reasons) ? (record.reasons as unknown[]).map(clean).filter(Boolean) : [];
    add(record, reasons[0] ?? null);
  });
  return rows;
};
