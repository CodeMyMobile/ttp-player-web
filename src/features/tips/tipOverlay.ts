// The full-screen tip player opens over the page it came from: the URL becomes /tips/<slug>
// (pushed, so the phone's back gesture closes the player), and the page underneath keeps
// rendering from the location kept in history state. A refresh drops that (the state is
// tagged with this page load), so /tips/<slug> then shows the tip page.
import type { Location } from "react-router-dom";

const LOAD_ID = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

interface OverlayState {
  tipOverlay?: { background: Location; loadId: string };
}

/** The page under an open tip player, or null (no player, or a stale one from before a refresh). */
export const tipOverlayBackground = (location: Pick<Location, "state">): Location | null => {
  const overlay = (location.state as OverlayState | null)?.tipOverlay;
  return overlay && overlay.loadId === LOAD_ID && overlay.background ? overlay.background : null;
};

/** History state for opening a tip over `location` (or over the same page, from another tip). */
export const tipOverlayState = (location: Location): OverlayState => ({
  tipOverlay: { background: tipOverlayBackground(location) ?? location, loadId: LOAD_ID },
});

// What opened the player, so focus goes back to it when it closes.
let opener: HTMLElement | null = null;
export const rememberTipOpener = (element: Element | null) => {
  opener = element instanceof HTMLElement ? element : null;
};
export const takeTipOpener = () => {
  const element = opener;
  opener = null;
  return element;
};
