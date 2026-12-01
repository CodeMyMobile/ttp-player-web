// The restring booking screen's rules (/<shop>/restring, VITE_SHOP_BOOKING_V2): the four
// steps, the service tier that follows from the string, tension choices, the price, the
// sticky bar's summary, the saved draft and the checkout item. Pure, so it's tested; the
// screen is RestringBookingPage.jsx.
import { catalogGaugesForString, restringUnitPrice } from "../playerFlow.js";
import { checkoutWalletOptions, planCheckoutWallet } from "../checkoutWallet.js";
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

/** The crosses string of a hybrid, from the catalog; null when it isn't one. */
export const chosenCrosses = (state, catalog) =>
  state?.hybrid && state?.crossesStringId && !state?.ownString
    ? (Array.isArray(catalog) ? catalog : []).find((row) => Number(row.id) === Number(state.crossesStringId)) || null
    : null;

/**
 * Strings that can go in the crosses: in stock, priced by the shop (the API prices a hybrid
 * from both strings' prices) and stocked in a gauge. Any category but a ready-made hybrid
 * set; not the mains string.
 */
// Ready-made hybrid sets (e.g. VS Touch / RPM Hybrid) are already two strings.
const HYBRID_SET_CATEGORIES = new Set(["gut_poly", "poly_multi"]);

export const crossesStrings = (catalog, mainsId = null) =>
  (Array.isArray(catalog) ? catalog : []).filter(
    (string) => string?.in_stock !== false && string?.string_price_cents != null
      && gaugesOf(string).length > 0 && Number(string.id) !== Number(mainsId)
      && !HYBRID_SET_CATEGORIES.has(string.category),
  );

/** The tier this booking goes under, or null until a string (or own string) is chosen. */
export const bookingTier = (state, { tiers, catalog }) =>
  state?.ownString ? ownStringTier(tiers) : tierForString(tiers, chosenString(state, catalog));

/** The price before tax: the string's restring price, or the own-string service price. */
export const bookingPriceCents = (state, { tiers, catalog }) => {
  const tier = bookingTier(state, { tiers, catalog });
  if (!tier) return null;
  // A hybrid: labour plus half of each string (checkout's and the API's rule).
  return restringUnitPrice(tier, state.ownString ? null : chosenString(state, catalog), chosenCrosses(state, catalog)).unitCents;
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
  const crosses = chosenCrosses(state, catalog);
  if (state?.ownString) parts.push("Own string");
  else if (string && crosses) {
    parts.push(`${[shortStringName(string), clean(state.gauge)].filter(Boolean).join(" ")} / ${[shortStringName(crosses), clean(state.crossesGauge)].filter(Boolean).join(" ")}`);
  } else if (string) parts.push([shortStringName(string), clean(state.gauge)].filter(Boolean).join(" "));
  if (parts.length && state?.tensionMode === "stringer") parts.push("stringer's tension");
  // Only a tension that can be booked (a half-typed or out-of-range one isn't shown).
  else if (parts.length && parseTension(state?.tensionLbs) !== null) parts.push(tensionLabel(state));
  if (!parts.length && clean(state?.racketName)) parts.push(clean(state.racketName));
  return parts.join(" · ");
};

/** Whether the step's choices are complete enough to go on. */
export const stepComplete = (stepKey, state, { tiers, catalog }) => {
  if (stepKey === "racket") return Boolean(clean(state?.racketName));
  if (stepKey === "string") {
    if (state?.ownString) return Boolean(ownStringTier(tiers)) && Boolean(clean(state.ownStringText));
    const string = chosenString(state, catalog);
    const mainsOk = Boolean(string && tierForString(tiers, string) && gaugesOf(string).includes(clean(state.gauge)));
    if (!state?.hybrid) return mainsOk;
    const crosses = chosenCrosses(state, catalog);
    return mainsOk && Boolean(crosses && gaugesOf(crosses).includes(clean(state.crossesGauge)));
  }
  if (stepKey === "tension") {
    if (state?.tensionMode === "stringer") return true;
    const crossesOk = state?.tensionCrossesLbs === null || state?.tensionCrossesLbs === undefined || state?.tensionCrossesLbs === ""
      || parseTension(state.tensionCrossesLbs) !== null;
    return parseTension(state?.tensionLbs) !== null && crossesOk;
  }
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
  // Exactly the tension they chose (the shared builder would clamp it to the string's
  // suggested range, undoing a typed 56 on a poly); the API checks 40-70.
  const mains = parseTension(state.tensionLbs);
  const crosses = parseTension(state.tensionCrossesLbs);
  const withTension = state.tensionMode !== "stringer" && mains !== null
    ? { ...item, tension_lbs_mains: mains, tension_lbs_crosses: crosses ?? mains }
    : item;
  const crossesString = chosenCrosses(state, catalog);
  const withCrossesString = crossesString
    ? { ...withTension, crosses_string_id: Number(crossesString.id), crosses_gauge: clean(state.crossesGauge) || null }
    : withTension;
  return state.racketId ? { ...withCrossesString, player_racket_id: Number(state.racketId) } : withCrossesString;
};

/** What the API accepts: 40 to 70 lbs. */
export const TENSION_LIMITS = { minLbs: 40, maxLbs: 70 };

/**
 * A typed or chosen tension as pounds: a number from 40 to 70, to the nearest half pound
 * ("52", "52.5", " 51.7 " -> 51.5). Null when it isn't one.
 */
export const parseTension = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(String(value).trim().replace(/\s*lbs?$/i, ""));
  if (!Number.isFinite(number)) return null;
  const rounded = Math.round(number * 2) / 2;
  return rounded >= TENSION_LIMITS.minLbs && rounded <= TENSION_LIMITS.maxLbs ? rounded : null;
};

/** Why a typed tension can't be used, or null when it's fine (or still empty). */
export const tensionProblem = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  return parseTension(value) === null ? `Enter a tension from ${TENSION_LIMITS.minLbs} to ${TENSION_LIMITS.maxLbs} lbs.` : null;
};

/**
 * Whether the tension step opens with separate mains and crosses showing: a hybrid, a split
 * they already have, or a tension the chips don't offer.
 */
export const tensionAdvancedByDefault = (state, chips) => {
  if (state?.crossesStringId) return true;
  if (state?.tensionMode === "stringer") return false;
  // Their own single tension has its own box; Advanced is for a split.
  if (state?.tensionCustom) {
    const split = parseTension(state?.tensionCrossesLbs);
    return split !== null && split !== parseTension(state?.tensionLbs);
  }
  const mains = parseTension(state?.tensionLbs);
  const crosses = parseTension(state?.tensionCrossesLbs);
  if (crosses !== null && crosses !== mains) return true;
  return mains !== null && !(Array.isArray(chips) ? chips : []).includes(mains);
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
    choice = { ownString: false, ownStringText: "", stringId: string.id, gauge, hybrid: false, crossesStringId: null, crossesGauge: null };
    if (item.crosses_string_id) {
      // A hybrid: only when its crosses can be booked again too.
      const crosses = crossesStrings(catalog, string.id).find((row) => Number(row.id) === Number(item.crosses_string_id));
      const crossesGauge = clean(item.crosses_gauge);
      if (!crosses || !gaugesOf(crosses).includes(crossesGauge)) return null;
      choice = { ...choice, hybrid: true, crossesStringId: crosses.id, crossesGauge };
    }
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
  const crosses = chosenCrosses(setup, catalog);
  const named = (row, gauge) => `${row?.brand ?? ""} ${row?.name ?? ""} ${gauge ?? ""}`.replace(/\s+/g, " ").trim();
  const what = setup.ownString
    ? `Your own: ${setup.ownStringText}`
    : crosses ? `${named(string, setup.gauge)} / ${named(crosses, setup.crossesGauge)}` : named(string, setup.gauge);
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

// ----- String search ----------------------------------------------------------------

/** Lower case, letters and digits, single spaces: "Hyper-G" and "hyper g" read the same. */
const searchWords = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const compact = (value) => searchWords(value).replace(/ /g, "");

/**
 * How well a string matches what's typed, or 0 for no match: by brand and model, model
 * alone, or any of its search aliases; case, spaces and punctuation ignored, partial matches
 * count ("hyperg" finds Hyper-G, "rpm" finds RPM Blast and RPM Rough). Higher is better.
 */
export const stringMatchScore = (string, query) => {
  const words = searchWords(query);
  if (!words) return 0;
  const tight = words.replace(/ /g, "");
  const name = searchWords(string?.name);
  const full = searchWords(`${string?.brand ?? ""} ${string?.name ?? ""}`);
  const aliases = (Array.isArray(string?.search_aliases) ? string.search_aliases : []).map(searchWords);
  // Every typed word starts a word of the text, in the order typed ("babolat rpm", "hyper g
  // so"); a stray fragment inside a word ("so" in "solinco") doesn't count.
  const allWords = (text) => {
    const textWords = text.split(" ");
    let from = 0;
    return words.split(" ").every((word) => {
      const at = textWords.findIndex((textWord, index) => index >= from && textWord.startsWith(word));
      if (at === -1) return false;
      from = at + 1;
      return true;
    });
  };
  if (name.startsWith(words) || compact(string?.name).startsWith(tight)) return 4;
  if (full.startsWith(words) || compact(full).startsWith(tight)) return 3;
  if (allWords(full) || compact(full).includes(tight)) return 2;
  if (aliases.some((alias) => alias.startsWith(words) || compact(alias).startsWith(tight) || allWords(alias))) return 1;
  return 0;
};

/** The strings that match, best first, then by brand and name. Nothing typed: none. */
export const searchStrings = (strings, query) =>
  (Array.isArray(strings) ? strings : [])
    .map((string) => ({ string, score: stringMatchScore(string, query) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || `${a.string.brand} ${a.string.name}`.localeCompare(`${b.string.brand} ${b.string.name}`))
    .map((row) => row.string);

/**
 * Up to three strings they've had at this shop, newest first, that can be booked now:
 * quick picks before they type.
 */
export const recentStrings = (orders, { vendorId, strings, limit = 3 }) => {
  const bookable = new Map((Array.isArray(strings) ? strings : []).map((string) => [Number(string.id), string]));
  const picks = [];
  [...(Array.isArray(orders) ? orders : [])]
    .filter((order) => order && Number(order.vendor_id) === Number(vendorId) && !order.cancelled_at)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0) || Number(b.id) - Number(a.id))
    .forEach((order) => (Array.isArray(order.items) ? order.items : []).forEach((item) => {
      const string = bookable.get(Number(item?.string_id));
      if ((item?.item_type || "restring") === "restring" && string && !picks.includes(string)) picks.push(string);
    }));
  return picks.slice(0, limit);
};

/** (310) 463-5004 from +13104635004, for "Text us at …"; null when there's no number. */
export const displayPhone = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return local.length === 10 ? `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}` : null;
};

// ----- Pick by feel -------------------------------------------------------------------

/** The four groups strings are sorted into in admin (restringing_strings.feel_group). */
export const FEEL_GROUPS = [
  { key: "spin", title: "Spin and bite" },
  { key: "control", title: "Control and feel" },
  { key: "comfort", title: "Comfort" },
  { key: "premium", title: "Premium feel" },
];

const priceOf = (string, ctx) => bookingPriceCents({ stringId: string.id, gauge: gaugesOf(string)[0] }, ctx);

/** A group's strings, cheapest first, then by brand and name. */
export const stringsInGroup = (strings, key, ctx) =>
  (Array.isArray(strings) ? strings : [])
    .filter((string) => string?.feel_group === key)
    .sort((a, b) => (priceOf(a, ctx) ?? 0) - (priceOf(b, ctx) ?? 0) || `${a.brand} ${a.name}`.localeCompare(`${b.brand} ${b.name}`));

/** The grid: each group with a string in it, its count and its lowest price ("from $42.98"). */
export const feelGroupTiles = (strings, ctx) =>
  FEEL_GROUPS.map((group) => {
    const members = stringsInGroup(strings, group.key, ctx);
    const prices = members.map((string) => priceOf(string, ctx)).filter((cents) => Number.isFinite(cents));
    return { ...group, count: members.length, fromCents: prices.length ? Math.min(...prices) : null };
  }).filter((tile) => tile.count > 0);

/**
 * The recommendation engine's answer as booking choices: the pick's string and its suggested
 * tension, when the shop can book that string. Null otherwise.
 */
export const recommendedChoice = (option, ctx) => {
  const string = (Array.isArray(ctx?.catalog) ? ctx.catalog : []).find((row) => Number(row.id) === Number(option?.string?.id));
  if (!string || string.in_stock === false || !tierForString(ctx.tiers, string)) return null;
  const gauges = gaugesOf(string);
  if (!gauges.length) return null;
  const { chips, defaultLbs } = tensionChoices(string.category);
  const suggested = Number(option.tension_lbs);
  return {
    string,
    gauges,
    tensionLbs: chips.includes(suggested) ? suggested : defaultLbs,
    reasons: Array.isArray(option.reasons) ? option.reasons : [],
  };
};

// ----- Review: tax, points and store credit ------------------------------------------

/** Tax on the booking: the shop's rate on the taxable part (the string, not the labour). */
export const bookingTaxCents = (state, { tiers, catalog }, taxRate) => {
  const tier = bookingTier(state, { tiers, catalog });
  if (!tier) return 0;
  const { taxableCents } = restringUnitPrice(tier, state.ownString ? null : chosenString(state, catalog), chosenCrosses(state, catalog));
  return Math.round(taxableCents * (Number(taxRate) || 0));
};

/**
 * Review's money: the price, tax and total, what points and credit they could put toward
 * it (checkout's own rules, so the two agree), what they've chosen, and what's left to pay.
 * pointsOffer and creditOffer are null when there's nothing to offer.
 */
export const reviewTotals = ({ priceCents, taxCents, wallet, usePoints = false, useCredit = false }) => {
  const price = Number(priceCents) || 0;
  const tax = Number(taxCents) || 0;
  const total = price + tax;
  const options = checkoutWalletOptions(wallet, total);
  const pointsOffer = options && options.maxPoints > 0
    ? { points: options.maxPoints, cents: (options.maxPoints / options.blockPoints) * options.blockCents }
    : null;
  const creditOffer = options && options.availableCredit > 0 ? options.availableCredit : null;
  const plan = planCheckoutWallet(options, total, {
    points: usePoints && pointsOffer ? pointsOffer.points : 0,
    useCredit: Boolean(useCredit && creditOffer),
  });
  return {
    priceCents: price,
    taxCents: tax,
    totalCents: total,
    pointsOffer,
    creditOffer,
    points: plan.points,
    pointsCents: plan.pointsCents,
    creditCents: plan.creditCents,
    dueCents: Math.max(0, total - plan.pointsCents - plan.creditCents),
  };
};

// ----- Tension guide -------------------------------------------------------------------

const POLY_CATEGORIES = new Set(["std_poly", "prem_poly"]);

/**
 * The tension step's short guide: the suggested range for this string (its chips), what
 * lower and higher tension do, and the nudge for anyone unsure. Polyester gets a note that
 * it's usually strung a little lower than softer strings.
 */
export const tensionGuide = (category, stringName = "") => {
  const { chips } = tensionChoices(category);
  const low = Math.min(...chips);
  const high = Math.max(...chips);
  const name = clean(stringName);
  return {
    suggested: `Suggested${name ? ` for ${name}` : ""}: ${low}–${high} lbs.`,
    lower: "Lower tension feels softer, with more power and comfort.",
    higher: "Higher tension feels firmer, with more control.",
    poly: POLY_CATEGORIES.has(category)
      ? "Polyester is usually strung a few pounds lower than softer strings."
      : null,
    unsure: "Not sure? Pick the middle, or let the stringer decide.",
  };
};

// ----- Tension stepper ------------------------------------------------------------------

/** One step of the − / + buttons: a pound, kept within 40 to 70. */
export const stepTension = (value, delta) => {
  const current = parseTension(value) ?? tensionChoices(null).defaultLbs;
  const next = Math.round((current + delta) * 2) / 2;
  return Math.min(TENSION_LIMITS.maxLbs, Math.max(TENSION_LIMITS.minLbs, next));
};

/** The string's suggested range: { minLbs, maxLbs, middleLbs }. */
export const suggestedTension = (category) => {
  const { chips, defaultLbs } = tensionChoices(category);
  return { minLbs: Math.min(...chips), maxLbs: Math.max(...chips), middleLbs: defaultLbs };
};

/**
 * Where a newly chosen string's tension starts: last time's when it's the same string
 * (and not a hybrid then or now), else what they had if it suits this string, else the
 * middle of its range.
 */
export const startingTension = (row, state, lastSetup) => {
  const fromLast = lastSetup && !lastSetup.ownString && !lastSetup.hybrid && !state?.hybrid
    && Number(lastSetup.stringId) === Number(row?.id);
  if (fromLast) {
    return {
      tensionMode: lastSetup.tensionMode,
      tensionLbs: lastSetup.tensionLbs ?? suggestedTension(row?.category).middleLbs,
      tensionCrossesLbs: lastSetup.tensionCrossesLbs ?? null,
    };
  }
  const { minLbs, maxLbs, middleLbs } = suggestedTension(row?.category);
  const current = parseTension(state?.tensionLbs);
  return {
    tensionMode: state?.tensionMode || "lbs",
    tensionLbs: current !== null && current >= minLbs && current <= maxLbs ? current : middleLbs,
    tensionCrossesLbs: null,
  };
};

/** The line under the value: in or out of the suggested range. */
export const tensionNote = (value, category) => {
  const lbs = parseTension(value);
  if (lbs === null) return null;
  const { minLbs, maxLbs } = suggestedTension(category);
  return lbs >= minLbs && lbs <= maxLbs ? "In the suggested range" : `Outside the suggested ${minLbs}–${maxLbs} lbs`;
};

// ----- Starting from a link (the Restring page) -----------------------------------------

/**
 * Where a link from the Restring page starts the booking, or null to start as usual:
 * - start=review&racket=<id>: that racket with its last setup here filled in, at Review
 *   (nothing is ordered until they tap Book); without a setup that can be booked again, at
 *   the string step with the racket chosen;
 * - start=string: the string step (focusing the search), with the linked racket or their
 *   one racket, else the racket step first;
 * - start=quiz: the same, opening "Help me choose" (the quiz) instead of focusing the search.
 * A link wins over a saved draft: it's what they just tapped.
 */
export const startFromLink = ({ start, racketId = null, stringId = null, rackets, orders, vendorId, tiers, catalog }) => {
  if (start !== "review" && start !== "string" && start !== "quiz") return null;
  const list = Array.isArray(rackets) ? rackets : [];
  const racket = (racketId && list.find((row) => String(row.id) === String(racketId))) || (list.length === 1 ? list[0] : null);
  const base = racket ? { racketId: racket.id, racketName: racket.display_name } : {};
  if (start === "review" && racket) {
    const setup = lastSetupForRacket(orders, { vendorId, racketId: racket.id, racketName: racket.display_name, tiers, catalog });
    let state = applyLastSetup(base, setup);
    // &string=<id> (home's "Picked for you"): last time's setup with that string instead, in
    // last time's gauge when it comes in it. Not bookable here: pick a string instead.
    if (setup && stringId) {
      const row = bookableStrings(catalog, tiers).find((string) => String(string.id) === String(stringId));
      if (!row) return { state: base, step: 1, focusSearch: true, openQuiz: false };
      const gauges = gaugesOf(row);
      state = {
        ...state,
        ownString: false,
        ownStringText: "",
        stringId: row.id,
        gauge: gauges.includes(clean(state.gauge)) ? state.gauge : gauges[0],
        hybrid: false,
        crossesStringId: null,
        crossesGauge: null,
      };
    }
    if (setup && stepComplete("review", state, { tiers, catalog })) return { state, step: 3, focusSearch: false, openQuiz: false };
  }
  const quiz = start === "quiz";
  return { state: base, step: racket ? 1 : 0, focusSearch: !quiz, openQuiz: quiz };
};

// ----- Review: their balance -----------------------------------------------------------

const countOf = (value) => Math.max(0, Math.floor(Number(value) || 0));
const pointsText = (count) => `${count} point${count === 1 ? "" : "s"}`;

/**
 * What they hold at this shop, for Review: "You have 192 points and $1 store credit"; once
 * they use some, what's left ("Left after this: 92 points · $1 store credit"); and, when
 * they hold points but no whole reward fits, how far they are from one. Null without a
 * wallet or with nothing to show.
 */
export const walletBalance = (wallet, totals) => {
  if (!wallet) return null;
  const points = countOf(wallet.points);
  const credit = countOf(wallet.credit_cents);
  const showPoints = points > 0 || wallet.loyalty_enabled === true;
  if (!showPoints && credit <= 0) return null;
  const have = [showPoints ? pointsText(points) : null, credit > 0 ? `${bookingDollars(credit)} store credit` : null].filter(Boolean);
  const usedPoints = countOf(totals?.points);
  const usedCredit = countOf(totals?.creditCents);
  const after = usedPoints || usedCredit
    ? [showPoints ? pointsText(points - usedPoints) : null, credit > 0 ? `${bookingDollars(credit - usedCredit)} store credit` : null].filter(Boolean)
    : null;
  const toNext = countOf(wallet.points_to_next_reward);
  const block = countOf(wallet.redeem_block_cents);
  return {
    have: `You have ${have.join(" and ")}`,
    after: after ? `Left after this: ${after.join(" · ")}` : null,
    next: showPoints && !totals?.pointsOffer && toNext > 0 && block > 0
      ? `${pointsText(toNext)} more to your next ${bookingDollars(block)} off`
      : null,
  };
};
