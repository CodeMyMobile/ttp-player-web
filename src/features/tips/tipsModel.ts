// Tip videos: the words around them (category, level, length) and how they stand in for
// YouTube's tip of the day in My Week. Pure, so it's tested.
import type { Tip, TipFormat } from "../../api/tips";
import type { TipVideo } from "../../utils/tipOfDay";

export const CATEGORY_LABELS: Record<string, string> = {
  serve: "Serve",
  return: "Return",
  forehand: "Forehand",
  backhand: "Backhand",
  volley: "Volley",
  overhead: "Overhead",
  footwork: "Footwork",
  strategy: "Strategy",
  doubles: "Doubles",
  mental: "Mental",
  fitness: "Fitness",
};

export const LEVEL_LABELS: Record<string, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const categoryLabel = (category: string) => CATEGORY_LABELS[category] ?? category;

/** 28.4 -> "0:28"; null when it isn't known. */
export const durationLabel = (seconds: number | null | undefined): string | null => {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return null;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** "Footwork · Intermediate · 0:28" (no level: every level, so it says nothing). */
export const tipMetaLine = (tip: Pick<Tip, "category" | "level" | "duration_seconds">): string =>
  [categoryLabel(tip.category), tip.level ? LEVEL_LABELS[tip.level] ?? tip.level : null, durationLabel(tip.duration_seconds)]
    .filter(Boolean)
    .join(" · ");

export const tipHref = (slug: string) => `/tips/${slug}`;

/** A tip as My Week's tip of the day: opens in the app, not on YouTube. */
export const tipAsVideo = (tip: Tip): TipVideo => ({
  videoId: tip.slug,
  title: tip.title,
  thumbnail: tip.thumb_url,
  channel: tip.coach?.name ?? null,
  duration: durationLabel(tip.duration_seconds),
  href: tipHref(tip.slug),
});

/** The rest of the tips, for "More tips" under one: same category first, then the others. */
export const moreTips = (tips: Tip[], current: Tip, limit = 6): Tip[] => {
  const others = tips.filter((tip) => tip.slug !== current.slug);
  return [
    ...others.filter((tip) => tip.category === current.category),
    ...others.filter((tip) => tip.category !== current.category),
  ].slice(0, limit);
};

export const FORMAT_LABELS: Record<TipFormat, string | null> = {
  singles: "Singles",
  doubles: "Doubles",
  // Suits any match: nothing to say on the card.
  both: null,
};

export const tipFormat = (tip: Pick<Tip, "format">): TipFormat =>
  tip.format === "singles" || tip.format === "doubles" ? tip.format : "both";

/** The Quick tips card's line: "Doubles · 0:35", or just "0:35" for a tip that suits both. */
export const tipCardLine = (tip: Pick<Tip, "format" | "duration_seconds">): string =>
  [FORMAT_LABELS[tipFormat(tip)], durationLabel(tip.duration_seconds)].filter(Boolean).join(" · ");

/**
 * A match's format as a tip format: singles is singles; doubles and mixed doubles are doubles;
 * dingles (two against one), and anything else or unclear, is both.
 */
export const matchTipFormat = (matchFormat: unknown): TipFormat => {
  const text = typeof matchFormat === "string" ? matchFormat.trim().toLowerCase().replace(/[_-]+/g, " ") : "";
  if (text === "singles") return "singles";
  if (text === "doubles" || text === "mixed doubles" || text === "mixed") return "doubles";
  return "both";
};

/** Whether a tip suits a match of this format ("both" on either side suits). */
export const tipSuits = (tip: Pick<Tip, "format">, format: TipFormat) =>
  format === "both" || tipFormat(tip) === "both" || tipFormat(tip) === format;

/**
 * The tip for a match: the first one not yet watched (completed) that suits it, in the Quick
 * tips order; if all are watched, the one watched longest ago; none suits, null.
 */
export const pickTipFor = (tips: Tip[], format: TipFormat): Tip | null => {
  const suited = tips.filter((tip) => tipSuits(tip, format));
  if (!suited.length) return null;
  const unwatched = suited.find((tip) => !tip.progress?.completed);
  if (unwatched) return unwatched;
  const when = (tip: Tip) => Date.parse(tip.progress?.last_completed_at ?? "") || 0;
  return suited.reduce((oldest, tip) => (when(tip) < when(oldest) ? tip : oldest));
};

const DAY_MS = 86_400_000;
export const TEASER_DAYS = 7;

const startOfDay = (time: number) => {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

/** "today", "tomorrow", or the weekday's name ("Saturday"). */
export const teaserDay = (startsAt: number, now: number): string => {
  const days = Math.round((startOfDay(startsAt) - startOfDay(now)) / DAY_MS);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return new Date(startsAt).toLocaleDateString("en-US", { weekday: "long" });
};

export interface TipTeaser {
  tip: Tip;
  /** "Before Saturday · 0:35 tip". */
  line: string;
}

/**
 * Up next's tip teaser: only for a match (not a lesson or clinic) starting within the next 7
 * days, with a tip that suits its format.
 */
export const tipTeaser = (
  event: { source: string; startsAt: number | null; matchFormat: unknown } | null,
  tips: Tip[] | null,
  now = Date.now(),
): TipTeaser | null => {
  if (!event || event.source !== "match" || event.startsAt === null || !tips?.length) return null;
  if (event.startsAt < now || event.startsAt - now > TEASER_DAYS * DAY_MS) return null;
  const tip = pickTipFor(tips, matchTipFormat(event.matchFormat));
  if (!tip) return null;
  const length = durationLabel(tip.duration_seconds);
  return { tip, line: `Before ${teaserDay(event.startsAt, now)} · ${length ? `${length} tip` : "tip"}` };
};
