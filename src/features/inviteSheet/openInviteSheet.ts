// "Invite players" opens over the match page from anywhere (the status card's Fill button,
// Match posted, the Invites list, old /matches/:id/invite links) through a window event that
// InviteSheetRoot (mounted once in App) listens for.
import { getStoredAuthToken } from "../../services/authToken";

export const INVITE_SHEET_EVENT = "ttp:invite-sheet";
/** The sheet changed the match (invites sent, someone added): the match page reloads, and says `message`. */
export const INVITE_SHEET_DONE_EVENT = "ttp:invite-sheet-done";

export interface InviteSheetDone {
  matchId: number;
  message: string | null;
}

/** Opens the sheet for a match; false when nobody's signed in. */
export const openInviteSheet = (matchId: number | string): boolean => {
  const id = Number(matchId);
  if (typeof window === "undefined" || !Number.isInteger(id) || id <= 0 || !getStoredAuthToken()) return false;
  window.dispatchEvent(new CustomEvent<number>(INVITE_SHEET_EVENT, { detail: id }));
  return true;
};

export const announceInviteSheetDone = (done: InviteSheetDone) => {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<InviteSheetDone>(INVITE_SHEET_DONE_EVENT, { detail: done }));
};
