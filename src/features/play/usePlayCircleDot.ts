import { useEffect, useState } from "react";

import { getPlayerCircle } from "../../api/matches";
import { getStoredAuthToken } from "../../services/authToken";
import type { CircleResponse } from "../../utils/homeCircle";
import {
  CIRCLE_SEEN_EVENT,
  CIRCLE_SEEN_STORAGE_KEY,
  circleMatchIds,
  hasUnseenCircleMatch,
  markCircleSeen,
  parseSeen,
} from "./circleDot";

// One lookup shared by the bottom tab bar, the top nav and the Matches row, and reused for
// two minutes, since each page mounts its own navs.
const FRESH_FOR_MS = 2 * 60 * 1000;
let cached: { at: number; response: CircleResponse } | null = null;
let inFlight: Promise<CircleResponse> | null = null;

export const loadCircle = (): Promise<CircleResponse> => {
  if (cached && Date.now() - cached.at < FRESH_FOR_MS) return Promise.resolve(cached.response);
  if (!inFlight) {
    const token = getStoredAuthToken() ?? undefined;
    inFlight = getPlayerCircle({ token })
      .then((response) => {
        cached = { at: Date.now(), response: (response ?? {}) as CircleResponse };
        return cached.response;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
};

const readSeen = (): string[] => {
  try {
    return parseSeen(localStorage.getItem(CIRCLE_SEEN_STORAGE_KEY));
  } catch {
    return [];
  }
};

const writeSeen = (seen: string[]) => {
  try {
    localStorage.setItem(CIRCLE_SEEN_STORAGE_KEY, JSON.stringify(seen));
  } catch {
    // Storage blocked: the dot just comes back next time.
  }
  window.dispatchEvent(new Event(CIRCLE_SEEN_EVENT));
};

/**
 * Whether the Play tab shows its dot: a circle match (circleDot.ts) the player hasn't seen on
 * Play yet. While they're on Play (`onPlay`) it marks everything there seen and shows nothing.
 * Any failure means no dot, never a broken nav.
 */
export const usePlayCircleDot = (enabled: boolean, onPlay: boolean): boolean => {
  const [ids, setIds] = useState<string[] | null>(null);
  const [, setSeenVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    loadCircle()
      .then((response) => {
        if (!cancelled) setIds(circleMatchIds(response));
      })
      .catch(() => {
        if (!cancelled) setIds([]);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || !onPlay || !ids || !hasUnseenCircleMatch(ids, readSeen())) return;
    writeSeen(markCircleSeen(ids, readSeen()));
  }, [enabled, onPlay, ids]);

  useEffect(() => {
    const onSeen = () => setSeenVersion((version) => version + 1);
    window.addEventListener(CIRCLE_SEEN_EVENT, onSeen);
    return () => window.removeEventListener(CIRCLE_SEEN_EVENT, onSeen);
  }, []);

  if (!enabled || onPlay || !ids) return false;
  return hasUnseenCircleMatch(ids, readSeen());
};
