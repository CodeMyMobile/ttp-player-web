/** The class page (VITE_LESSONS_V2, docs/LessonClass.dc.html): its words. No React here. */
import type { ClassPage, ClassPack, ClassWeather, LessonClass } from "../../api/lessonClasses";
import { weatherView, type WeatherIcon } from "../../components/homeV3/weatherModel";
import { dayHeading, dollars, pointsWorth, timeRange } from "./lessonsListModel";

/** "Today, Thu Dec 3 · 8:00–10:00 PM", "Tomorrow, Fri Dec 4 · …", "Sat Dec 5 · …". */
export const whenLine = (lesson: Pick<LessonClass, "date" | "starts_at" | "ends_at">, today: string | null): string => {
  if (!lesson.date) return timeRange(lesson.starts_at, lesson.ends_at);
  const day = dayHeading(lesson.date);
  let prefix = day;
  if (today && lesson.date === today) prefix = `Today, ${day}`;
  else if (today && lesson.date === nextDay(today)) prefix = `Tomorrow, ${day}`;
  const time = timeRange(lesson.starts_at, lesson.ends_at);
  return time ? `${prefix} · ${time}` : prefix;
};

const nextDay = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
};

/** The venue's date today, from the browser's clock in the venues' time zone. */
export const todayIn = (timeZone: string, now = new Date()): string => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
};

const startClock = (startsAt: string | null) => {
  if (!startsAt) return null;
  const hour = Number(startsAt.slice(11, 13));
  return `${hour % 12 || 12}:${startsAt.slice(14, 16)} ${hour < 12 ? "AM" : "PM"}`;
};

/**
 * The class page's weather line: "64° sunny at 8:00 AM" (the shared weather words, with
 * "· windy" when it is), and "40% chance of rain" in amber at 40% or more. Null outside the
 * forecast window or without coordinates (the API sends nothing then).
 */
export const weatherLine = (
  weather: ClassWeather | null,
  startsAt: string | null,
): { text: string; icon: WeatherIcon | null; rain: string | null } | null => {
  const view = weatherView(weather);
  if (!view) return null;
  const at = startClock(startsAt);
  const rainChance = Number(weather?.rain_chance);
  return {
    text: at ? `${view.text} at ${at}` : view.text,
    icon: view.icon,
    rain: weather?.rain_chance !== null && weather?.rain_chance !== undefined && Number.isFinite(rainChance) && rainChance >= 40 ? `${Math.round(rainChance)}% chance of rain` : null,
  };
};

/** "Level 4.0+", "All levels". */
export const levelChip = (lesson: Pick<LessonClass, "level">): string => (lesson.level ? `Level ${lesson.level.label}` : "All levels");

/** "Open · up to 8", "Level-restricted · up to 8", "Open". */
export const formatChip = (lesson: Pick<LessonClass, "format" | "spots">): string =>
  [lesson.format === "restricted" ? "Level-restricted" : "Open", lesson.spots.limit ? `up to ${lesson.spots.limit}` : null].filter(Boolean).join(" · ");

/** "3 players going" and who you know; "Be the first to book" when nobody has. */
export const goingLines = (going: ClassPage["going"]): { title: string; detail: string | null } => {
  if (!going.count) return { title: "Be the first to book", detail: null };
  const youreGoing = going.players.some((person) => person.is_you);
  const title = youreGoing
    ? going.count === 1
      ? "You're going"
      : `You and ${going.count - 1} ${going.count - 1 === 1 ? "other" : "others"} going`
    : `${going.count} ${going.count === 1 ? "player" : "players"} going`;
  const social = going.social;
  const detail = social
    ? social.via === "league"
      ? `Including ${social.first_name} from your ${social.league_name || "league"}`
      : `Including ${social.first_name} from your circle`
    : null;
  return { title, detail };
};

/** "2 friends from your circle play 4.0+", or null without any. */
export const circleLine = (circle: ClassPage["circle_fits"], lesson: Pick<LessonClass, "level">): string | null => {
  if (!circle || !circle.count) return null;
  const who = circle.count === 1 ? "1 friend from your circle plays" : `${circle.count} friends from your circle play`;
  return `${who} ${lesson.level ? lesson.level.label : "at this level"}`;
};

/** The pack nudge: "5 classes for $200 ($40 each) and 200 points at The Tennis Garage (worth $10). Use them on any of Stan's classes." */
export const packNudge = (packs: ClassPack[], coachFirstName: string | null): { title: string; body: string } | null => {
  const pack = packs[0];
  if (!pack) return null;
  const price = dollars(pack.price_cents);
  const each = dollars(pack.per_class_cents);
  const credit = pack.garage_reward ? ` and ${pointsWorth(pack.garage_reward.points, pack.garage_reward.credit_cents, pack.garage_reward.shop_name)}` : "";
  const coach = coachFirstName ? `${coachFirstName}'s` : "this coach's";
  return {
    title: "Coming back? Save with a class pack",
    body: `${pack.lesson_count} classes for ${price} (${each} each)${credit}. Use them on any of ${coach} classes.`,
  };
};

/** The footer's "or $40 with a pack": the cheapest per-class price among the coach's packs. */
export const packFromCents = (packs: ClassPack[]): number | null => {
  const prices = packs.map((pack) => pack.per_class_cents).filter((cents) => Number.isFinite(cents) && cents > 0);
  return prices.length ? Math.min(...prices) : null;
};

// ─── ?ref= from a share or invite link, kept until the player books (POST …/referral) ───

const refKey = (id: number | string) => `ttp_lesson_ref:${id}`;

export const rememberRef = (id: number | string, ref: string | null, storage: Pick<Storage, "setItem"> | null) => {
  const token = String(ref || "").trim();
  if (!storage || !token || token.length > 32 || !/^[A-Za-z0-9_-]+$/.test(token)) return;
  try {
    storage.setItem(refKey(id), token);
  } catch {
    // Storage blocked: the booking just isn't credited to the link.
  }
};

export const readRef = (id: number | string, storage: Pick<Storage, "getItem"> | null): string | null => {
  try {
    return storage?.getItem(refKey(id)) || null;
  } catch {
    return null;
  }
};
