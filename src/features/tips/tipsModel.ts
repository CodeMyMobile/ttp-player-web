// Tip videos: the words around them (category, level, length) and how they stand in for
// YouTube's tip of the day in My Week. Pure, so it's tested.
import type { Tip } from "../../api/tips";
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
