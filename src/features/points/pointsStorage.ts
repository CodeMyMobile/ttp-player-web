/**
 * The little that points on home keeps in the browser: the balance last seen (for the
 * "+25 points" toast) and whether the intro banner was dismissed. Every read and write
 * is wrapped: private windows and blocked storage just mean no toast and the banner
 * showing again, never a broken home page.
 */
import { POINTS_STORAGE } from "./config";

const storage = (): Storage | null => {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
};

export const readLastSeenPoints = (): number | null => {
  try {
    const value = storage()?.getItem(POINTS_STORAGE.lastSeen);
    if (value === null || value === undefined || value === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const writeLastSeenPoints = (points: number): void => {
  try {
    storage()?.setItem(POINTS_STORAGE.lastSeen, String(points));
  } catch {
    // Nothing to do: the next visit just won't toast.
  }
};

export const isIntroDismissed = (): boolean => {
  try {
    return storage()?.getItem(POINTS_STORAGE.introDismissed) === "1";
  } catch {
    return false;
  }
};

export const dismissIntro = (): void => {
  try {
    storage()?.setItem(POINTS_STORAGE.introDismissed, "1");
  } catch {
    // The banner hides for this visit either way.
  }
};
