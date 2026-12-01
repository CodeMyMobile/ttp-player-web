/**
 * How closely a class's level matches the player's, for the "At your level" / "Near your
 * level" chips on home.
 *
 * The same rule that decides which classes a player sees (fitsPlayerLevel, and the API's
 * classFitsLevel), so the chip and the list agree:
 *
 *   exact  the player's shown level is inside the class's band ("3.5-4.0" for a 4.0)
 *   near   a class a quarter above them, or below them but with its top no more than a quarter
 *          under their level (a 4.25-4.5 class for a 4.5); an open band ("4.0+") up to half a
 *          level below
 *   null   anything further, or either level unknown: nothing is claimed
 *
 * The player's level is compared as it is shown, the nearest half: a played 4.6 is a 4.5.
 * A "3.5+" class is a 3.5 class that stronger players may join, so a 4.0 is near it, not at it.
 */
import { PLAY_DOWN, PLAY_UP, UPPER_REACH, type LevelBand } from "./groupLessonLevelFit";

export type LevelFit = "exact" | "near";

const toLevel = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const level = Number(value);
  return Number.isFinite(level) ? level : null;
};

export const shownLevel = (level: unknown): number | null => {
  const value = toLevel(level);
  return value === null ? null : Math.round(value * 2) / 2;
};

export const levelMatch = (band: LevelBand | null | undefined, viewerLevel: unknown): LevelFit | null => {
  const shown = shownLevel(viewerLevel);
  const min = toLevel(band?.min);
  if (shown === null || min === null) return null;
  const max = toLevel(band?.max);
  const top = max ?? min;
  if (shown >= min && shown <= top) return "exact";
  // Up only a quarter; down half a level for an open band, a quarter for one with a top.
  if (shown >= min - PLAY_UP && shown <= top + (max === null ? PLAY_DOWN : UPPER_REACH)) return "near";
  return null;
};

export const levelMatchLabel = (fit: LevelFit | null): string | null =>
  fit === "exact" ? "At your level" : fit === "near" ? "Near your level" : null;
