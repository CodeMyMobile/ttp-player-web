import { request } from "./http";
import { getStoredAuthToken } from "../services/authToken";

export type TipFormat = "singles" | "doubles" | "both";

/** A signed-in player's viewing of a tip. Completed = watched at least 80%. */
export interface TipProgress {
  viewed: boolean;
  last_viewed_at: string | null;
  completed: boolean;
  last_completed_at: string | null;
}

/** A published tip video (ttp-api GET /tips). Files are on CloudFront; no sign-in needed. */
export interface Tip {
  slug: string;
  title: string;
  summary: string | null;
  /** "serve", "footwork", ... */
  category: string;
  /** "beginner" | "intermediate" | "advanced", or null for every level. */
  level: string | null;
  /** Which matches it suits; "both" suits any. Older API builds leave it out. */
  format?: TipFormat;
  coach: { id: number; name: string; photo_url: string | null; slug: string | null } | null;
  video_url: string;
  poster_url: string;
  /** 280×498, for the home row. */
  thumb_url: string;
  duration_seconds: number | null;
  width: number | null;
  height: number | null;
  /** Only for a signed-in player. */
  progress?: TipProgress;
}

const token = () => getStoredAuthToken() ?? undefined;

/** Published tips; signed in, each with the player's progress. */
export const listTips = (signal?: AbortSignal) =>
  request<{ tips: Tip[] }>("/tips", { signal, token: token() }).then((data) => (Array.isArray(data?.tips) ? data.tips : []));

export const getTip = (slug: string, signal?: AbortSignal) =>
  request<{ tip: Tip }>(`/tips/${encodeURIComponent(slug)}`, { signal }).then((data) => data.tip);

/** Records a play starting, or 80% watched. Signed in only: logged out, nothing is sent. */
export const recordTipView = (slug: string, event: "start" | "complete") => {
  const auth = token();
  if (!auth) return Promise.resolve(null);
  return request<{ progress: TipProgress }>(`/tips/${encodeURIComponent(slug)}/views`, {
    method: "POST",
    token: auth,
    body: { event },
  })
    .then((data) => data?.progress ?? null)
    .catch(() => null);
};
