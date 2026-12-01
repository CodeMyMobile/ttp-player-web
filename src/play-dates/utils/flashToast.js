// A one-time message for a match page to show when it next opens ("3 invites sent" after the
// invite screen goes back to Match details). Kept in sessionStorage per match, read once, so
// it survives the route change but never shows twice. Storage failures just mean no toast.

const keyFor = (matchId) => `ttp_flash_toast_${matchId}`;

export const setFlashToast = (matchId, message) => {
  try {
    sessionStorage.setItem(keyFor(matchId), JSON.stringify({ message, at: Date.now() }));
  } catch {
    // ignore storage errors
  }
};

/** The message for this match, if one was left in the last minute; cleared as it's read. */
export const takeFlashToast = (matchId, now = Date.now()) => {
  try {
    const raw = sessionStorage.getItem(keyFor(matchId));
    if (!raw) return null;
    sessionStorage.removeItem(keyFor(matchId));
    const { message, at } = JSON.parse(raw);
    return typeof message === "string" && now - Number(at) < 60000 ? message : null;
  } catch {
    return null;
  }
};
