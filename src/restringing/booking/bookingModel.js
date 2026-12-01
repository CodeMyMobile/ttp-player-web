// The restring booking screen's rules (/<shop>/restring, VITE_SHOP_BOOKING_V2): the four
// steps, the service tier that follows from the string, tension choices, the price, the
// sticky bar's summary, the saved draft and the checkout item. Pure, so it's tested; the
// screen is RestringBookingPage.jsx.
import { catalogGaugesForString, restringUnitPrice } from "../playerFlow.js";
import { STRING_CHOICE, buildVendorPageCheckoutItem, tensionConfigForCategory } from "../vendorPage.js";

export const BOOKING_STEPS = [
  { key: "racket", title: "Racket" },
  { key: "string", title: "String" },
  { key: "tension", title: "Tension" },
  { key: "review", title: "Review" },
];

const clean = (value) => String(value ?? "").trim();

/** $52, $51.98. */
export const bookingDollars = (cents) => {
  const value = Number(cents) || 0;
  return value % 100 === 0 ? `$${value / 100}` : `$${(value / 100).toFixed(2)}`;
};

/** The service a string is booked under: the tier for its category (the API requires a match). */
export const tierForString = (tiers, string) =>
  (Array.isArray(tiers) ? tiers : []).find(
    (tier) => string && tier?.string_category && tier.string_category === string.category,
  ) || null;

/** "Bring my own string": the tier with no string category. */
export const ownStringTier = (tiers) =>
  (Array.isArray(tiers) ? tiers : []).find((tier) => tier && tier.string_category === null) || null;

/** The strings the screen offers: in stock, priced, with a tier to book them under. */
export const bookableStrings = (catalog, tiers) =>
  (Array.isArray(catalog) ? catalog : []).filter(
    (string) => string?.in_stock !== false && tierForString(tiers, string) && catalogGaugesForString(string).length > 0,
  );

export const gaugesOf = (string) => (string ? catalogGaugesForString(string) : []);

/** Tension chips for a string's category: its range in 2 lb steps (e.g. 48, 50, 52). */
export const tensionChoices = (category) => {
  const { defaultLbs, minLbs, maxLbs, isFallback } = tensionConfigForCategory(category);
  const chips = isFallback
    ? [defaultLbs - 2, defaultLbs, defaultLbs + 2]
    : Array.from({ length: Math.floor((maxLbs - minLbs) / 2) + 1 }, (_, index) => minLbs + index * 2);
  return { chips, defaultLbs };
};

/** The string chosen in state, from the catalog. */
export const chosenString = (state, catalog) =>
  state?.stringId ? (Array.isArray(catalog) ? catalog : []).find((row) => Number(row.id) === Number(state.stringId)) || null : null;

/** The tier this booking goes under, or null until a string (or own string) is chosen. */
export const bookingTier = (state, { tiers, catalog }) =>
  state?.ownString ? ownStringTier(tiers) : tierForString(tiers, chosenString(state, catalog));

/** The price before tax: the string's restring price, or the own-string service price. */
export const bookingPriceCents = (state, { tiers, catalog }) => {
  const tier = bookingTier(state, { tiers, catalog });
  if (!tier) return null;
  return restringUnitPrice(tier, state.ownString ? null : chosenString(state, catalog)).unitCents;
};

const shortStringName = (string) => clean(string?.name) || clean(string?.brand);

/**
 * The sticky bar's summary of the choices so far: "Hyper-G 17 · 52 lbs", "Own string ·
 * stringer's tension", or the racket before a string is chosen.
 */
export const bookingSummary = (state, { catalog }) => {
  const parts = [];
  const string = chosenString(state, catalog);
  if (state?.ownString) parts.push("Own string");
  else if (string) parts.push([shortStringName(string), clean(state.gauge)].filter(Boolean).join(" "));
  if (parts.length && state?.tensionMode === "stringer") parts.push("stringer's tension");
  else if (parts.length && Number(state?.tensionLbs) > 0) parts.push(`${Number(state.tensionLbs)} lbs`);
  if (!parts.length && clean(state?.racketName)) parts.push(clean(state.racketName));
  return parts.join(" · ");
};

/** Whether the step's choices are complete enough to go on. */
export const stepComplete = (stepKey, state, { tiers, catalog }) => {
  if (stepKey === "racket") return Boolean(clean(state?.racketName));
  if (stepKey === "string") {
    if (state?.ownString) return Boolean(ownStringTier(tiers)) && Boolean(clean(state.ownStringText));
    const string = chosenString(state, catalog);
    return Boolean(string && tierForString(tiers, string) && gaugesOf(string).includes(clean(state.gauge)));
  }
  if (stepKey === "tension") return state?.tensionMode === "stringer" || Number(state?.tensionLbs) > 0;
  return BOOKING_STEPS.slice(0, 3).every((step) => stepComplete(step.key, state, { tiers, catalog }));
};

/** Where to start: a saved draft's step; else straight to the string with their one racket. */
export const startingPoint = ({ draft, rackets }) => {
  if (draft?.state) return { state: draft.state, step: Math.min(Math.max(Number(draft.step) || 0, 0), 3) };
  const list = Array.isArray(rackets) ? rackets : [];
  if (list.length === 1) {
    return { state: { racketId: list[0].id, racketName: list[0].display_name }, step: 1 };
  }
  return { state: {}, step: 0 };
};

/** The order item checkout takes, with the saved racket the player picked. */
export const bookingCheckoutItem = (state, { tiers, catalog }) => {
  const tier = bookingTier(state, { tiers, catalog });
  if (!tier) return null;
  const item = buildVendorPageCheckoutItem({
    tier,
    stringChoice: state.ownString ? STRING_CHOICE.OWN : STRING_CHOICE.SPECIFIED,
    stringId: state.ownString ? null : state.stringId,
    gauge: state.ownString ? null : state.gauge,
    ownStringText: state.ownString ? state.ownStringText : "",
    tensionLbs: state.tensionLbs,
    stringerChoosesTension: state.tensionMode === "stringer",
    racketMakeModel: state.racketName,
  });
  return state.racketId ? { ...item, player_racket_id: Number(state.racketId) } : item;
};

/** "Thu, Dec 3": when it's ready if dropped off today, from the shop's turnaround. */
export const readyByLabel = (turnaroundDays, now = new Date(), locale = "en-US") => {
  const days = Number(turnaroundDays);
  if (!Number.isFinite(days) || days < 0) return null;
  const date = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric" }).format(date);
};

// The screen's choices, kept for a day in this tab, so signing in at the end (even through
// Google and back) loses nothing.
const DRAFT_VERSION = 1;
const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const draftKey = (vendorId) => `ttp.restringBooking.${vendorId}`;

const sessionStore = () => {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
};

export const saveBookingDraft = (vendorId, draft, { storage = sessionStore(), now = Date.now() } = {}) => {
  if (!storage || !vendorId) return false;
  try {
    storage.setItem(draftKey(vendorId), JSON.stringify({ version: DRAFT_VERSION, savedAt: now, ...draft }));
    return true;
  } catch {
    return false;
  }
};

export const loadBookingDraft = (vendorId, { storage = sessionStore(), now = Date.now() } = {}) => {
  if (!storage || !vendorId) return null;
  try {
    const stored = JSON.parse(storage.getItem(draftKey(vendorId)) || "null");
    if (!stored || stored.version !== DRAFT_VERSION || now - Number(stored.savedAt) > DRAFT_MAX_AGE_MS) return null;
    return stored;
  } catch {
    return null;
  }
};

export const clearBookingDraft = (vendorId, { storage = sessionStore() } = {}) => {
  try {
    storage?.removeItem(draftKey(vendorId));
  } catch {
    // ignore storage errors
  }
};
