import { request } from "./http";

/** A published tip video (ttp-api GET /tips). Files are on CloudFront; no sign-in needed. */
export interface Tip {
  slug: string;
  title: string;
  summary: string | null;
  /** "serve", "footwork", ... */
  category: string;
  /** "beginner" | "intermediate" | "advanced", or null for every level. */
  level: string | null;
  coach: { id: number; name: string; photo_url: string | null; slug: string | null } | null;
  video_url: string;
  poster_url: string;
  /** 280×498, for the home row. */
  thumb_url: string;
  duration_seconds: number | null;
  width: number | null;
  height: number | null;
}

export const listTips = (signal?: AbortSignal) =>
  request<{ tips: Tip[] }>("/tips", { signal }).then((data) => (Array.isArray(data?.tips) ? data.tips : []));

export const getTip = (slug: string, signal?: AbortSignal) =>
  request<{ tip: Tip }>(`/tips/${encodeURIComponent(slug)}`, { signal }).then((data) => data.tip);
