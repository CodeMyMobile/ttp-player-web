// The restring booking screen's rules (/<shop>/restring, VITE_SHOP_BOOKING_V2): the four
// steps, the service tier that follows from the string, tension choices, the price, the
// sticky bar's summary, the saved draft and the checkout item. Pure, so it's tested; the
// screen is RestringBookingPage.jsx.
import { catalogGaugesForString, restringUnitPrice } from "../playerFlow.js";
import { STRING_CHOICE, STRINGER_TENSION_NOTE, buildVendorPageCheckoutItem, tensionConfigForCategory } from "../vendorPage.js";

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

/** "52 lbs", or "52/50 lbs" when the crosses differ. */
export const tensionLabel = (state) => {
  const mains = Number(state?.tensionLbs);
  const crosses = Number(state?.tensionCrossesLbs);
  return Number.isFinite(crosses) && crosses > 0 && crosses !== mains ? `${mains}/${crosses} lbs` : `${mains} lbs`;
};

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
  else if (parts.length && Number(state?.tensionLbs) > 0) parts.push(tensionLabel(state));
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
  const crosses = Number(state.tensionCrossesLbs);
  const withCrosses = state.tensionMode !== "stringer" && Number.isFinite(crosses) && crosses > 0
    ? { ...item, tension_lbs_crosses: crosses }
    : item;
  return state.racketId ? { ...withCrosses, player_racket_id: Number(state.racketId) } : withCrosses;
};

// ----- "Same as last time" ------------------------------------------------------------

/** The same rule as the API's saved rackets: lower case, letters and digits, single spaces. */
export const normalizeRacketName = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const lbs = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number * 2) / 2 : null;
};

/**
 * What this racket was last strung with at this shop, to offer as "Same as last time": the
 * newest uncancelled restring of it (by saved racket, or by name for older orders), as
 * booking-screen choices. Null when there isn't one, or when it can't be booked again as it
 * was: the string is gone or that gauge isn't stocked, or it was a hybrid (not offered yet).
 */
export const lastSetupForRacket = (orders, { vendorId, racketId = null, racketName = "", tiers, catalog }) => {
  const key = normalizeRacketName(racketName);
  if (!racketId && !key) return null;
  const candidates = [];
  (Array.isArray(orders) ? orders : []).forEach((order) => {
    if (!order || Number(order.vendor_id) !== Number(vendorId) || order.cancelled_at) return;
    (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      if ((item?.item_type || "restring") !== "restring") return;
      const sameRacket = racketId && item.player_racket_id
        ? Number(item.player_racket_id) === Number(racketId)
        : key && normalizeRacketName(item.racket_make_model) === key;
      if (sameRacket) candidates.push({ item, at: new Date(order.created_at || 0).getTime(), orderId: Number(order.id) || 0 });
    });
  });
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.at - a.at || b.orderId - a.orderId || Number(b.item.id) - Number(a.item.id));
  const { item, at } = candidates[0];
  if (item.crosses_string_id) return null;

  const stringerTension = item.notes === STRINGER_TENSION_NOTE || (lbs(item.tension_lbs_mains) === null && !item.advice_requested);
  const mains = lbs(item.tension_lbs_mains);
  const crosses = lbs(item.tension_lbs_crosses);
  const tension = stringerTension || mains === null
    ? { tensionMode: "stringer", tensionLbs: null, tensionCrossesLbs: null }
    : { tensionMode: "lbs", tensionLbs: mains, tensionCrossesLbs: crosses !== null && crosses !== mains ? crosses : null };

  let choice;
  if (clean(item.own_string_text) && !item.string_id) {
    if (!ownStringTier(tiers)) return null;
    choice = { ownString: true, ownStringText: clean(item.own_string_text), stringId: null, gauge: null };
  } else {
    const string = (Array.isArray(catalog) ? catalog : []).find((row) => Number(row.id) === Number(item.string_id));
    const gauge = clean(item.gauge);
    if (!string || string.in_stock === false || !tierForString(tiers, string) || !gaugesOf(string).includes(gauge)) return null;
    choice = { ownString: false, ownStringText: "", stringId: string.id, gauge };
  }
  return { ...choice, ...tension, strungAt: Number.isFinite(at) && at > 0 ? new Date(at).toISOString() : null };
};

/** The booking's choices with last time's string and tension filled in (racket unchanged). */
export const applyLastSetup = (state, setup) => {
  if (!setup) return state;
  const choices = { ...setup };
  delete choices.strungAt;
  return { ...state, ...choices };
};

/** "Solinco Hyper-G 17 · 52 lbs" for the card. */
export const lastSetupLabel = (setup, catalog) => {
  if (!setup) return "";
  const string = setup.ownString ? null : chosenString(setup, catalog);
  const what = setup.ownString ? `Your own: ${setup.ownStringText}` : `${string?.brand ?? ""} ${string?.name ?? ""} ${setup.gauge ?? ""}`.replace(/\s+/g, " ").trim();
  const tension = setup.tensionMode === "stringer" ? "stringer's tension" : tensionLabel(setup);
  return `${what} · ${tension}`;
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
