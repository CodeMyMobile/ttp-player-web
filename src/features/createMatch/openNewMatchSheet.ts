// The New match sheet opens from anywhere (the + button, AppNav, home) without threading a
// callback through: a window event that NewMatchSheetRoot (mounted once in App) listens for.
import { isCreateV2Enabled } from "../../utils/featureFlags";
import { getStoredAuthToken } from "../../services/authToken";
import type { MatchPrefill } from "./createMatchModel";

export const NEW_MATCH_SHEET_EVENT = "ttp:new-match-sheet";

/**
 * Opens the sheet; returns false when VITE_CREATE_V2 is off or nobody's signed in, so the
 * caller does what it did before (the old flow, or its sign-in). With a prefill (a challenge or
 * "play with this player"), it opens as private singles with that player invited.
 */
export const openNewMatchSheet = (prefill: MatchPrefill | null = null): boolean => {
  if (!isCreateV2Enabled() || typeof window === "undefined" || !getStoredAuthToken()) return false;
  window.dispatchEvent(new CustomEvent<MatchPrefill | null>(NEW_MATCH_SHEET_EVENT, { detail: prefill }));
  return true;
};
