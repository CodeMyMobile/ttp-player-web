import { useEffect, useState } from "react";

import { listTips, type Tip, type TipProgress } from "../../api/tips";

// One copy of the published tips for the page: the Quick tips row, Up next's teaser and the
// player read it, so they agree on order and on what's been watched.
let cached: { tips: Tip[]; at: number } | null = null;
let pending: Promise<Tip[]> | null = null;
const listeners = new Set<(tips: Tip[]) => void>();
const FRESH_MS = 60_000;

const publish = (tips: Tip[]) => {
  cached = { tips, at: Date.now() };
  listeners.forEach((listener) => listener(tips));
};

export const loadTips = (force = false): Promise<Tip[]> => {
  if (!force && cached && Date.now() - cached.at < FRESH_MS) return Promise.resolve(cached.tips);
  if (!pending) {
    pending = listTips()
      .then((tips) => {
        publish(tips);
        return tips;
      })
      .catch(() => cached?.tips ?? [])
      .finally(() => {
        pending = null;
      });
  }
  return pending;
};

/** After a view is recorded: the tip's new progress, everywhere at once. */
export const updateTipProgress = (slug: string, progress: TipProgress | null) => {
  if (!cached || !progress) return;
  publish(cached.tips.map((tip) => (tip.slug === slug ? { ...tip, progress } : tip)));
};

/** Published tips (null while loading the first time). `enabled` false: never asks. */
export function useTips(enabled = true): Tip[] | null {
  const [tips, setTips] = useState<Tip[] | null>(cached?.tips ?? null);
  useEffect(() => {
    if (!enabled) return undefined;
    listeners.add(setTips);
    loadTips().then(setTips);
    return () => {
      listeners.delete(setTips);
    };
  }, [enabled]);
  return enabled ? tips : null;
}

/** For tests. */
export const resetTipsCache = () => {
  cached = null;
  pending = null;
};
