// The New match sheet opens from anywhere (the + button, AppNav, home) without threading a
// callback through: a window event that NewMatchSheetRoot (mounted once in App) listens for.
import { isCreateV2Enabled } from "../../utils/featureFlags";

export const NEW_MATCH_SHEET_EVENT = "ttp:new-match-sheet";

/** Opens the sheet; returns false when VITE_CREATE_V2 is off (the caller uses /create). */
export const openNewMatchSheet = (): boolean => {
  if (!isCreateV2Enabled() || typeof window === "undefined") return false;
  window.dispatchEvent(new CustomEvent(NEW_MATCH_SHEET_EVENT));
  return true;
};
