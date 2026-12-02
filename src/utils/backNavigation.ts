// Back on a detail page: back through the app's own history when the person came from inside
// the app (Home -> match -> back is Home again), and to a fallback page only when there's none
// (opened from a shared link, a text or a fresh tab).
import { useCallback } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Whether this page was reached from another page of the app. React Router numbers its own
 * history entries (history.state.idx, 0 for the first page it showed); browser history length
 * would also count the pages before the app, and going back to them would leave it.
 */
export const hasInAppHistory = (state: unknown = typeof window !== "undefined" ? window.history.state : null): boolean => {
  const idx = (state as { idx?: unknown } | null)?.idx;
  return typeof idx === "number" && idx > 0;
};

/** A back handler: history when there's some in the app, else `fallback` (replacing this page). */
export function useBackOr(fallback: string): () => void {
  const navigate = useNavigate();
  return useCallback(() => {
    if (hasInAppHistory()) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}
