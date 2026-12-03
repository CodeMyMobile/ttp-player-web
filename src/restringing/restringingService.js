import api, { unwrap } from "../services/api.js";

const qs = (params) => {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, value);
  });
  const text = query.toString();
  return text ? `?${text}` : "";
};

export const listServiceTiers = () =>
  unwrap(api("/restringing/service-tiers")).then((data) => data.service_tiers || []);

export const listVendors = ({ lat = null, lng = null } = {}) =>
  unwrap(api(`/restringing/vendors${qs({ lat, lng })}`)).then((data) => data.vendors || []);

export const getVendorProfile = (vendorId) =>
  unwrap(api(`/restringing/vendors/${vendorId}`)).then((data) => data.vendor);

// The rackets players can buy at the shop (listed for players): never cost or coach earnings.
export const listVendorRackets = (vendorId) =>
  unwrap(api(`/restringing/vendors/${vendorId}/rackets`)).then((data) => (Array.isArray(data?.rackets) ? data.rackets : []));

export const listVendorStrings = ({ vendorId, serviceTierId }) =>
  unwrap(api(`/restringing/vendors/${vendorId}/catalog${qs({ service_tier_id: serviceTierId })}`));

// The string recommendation engine (shared with the coach app): five answers and a shop in,
// { options: [pick, ...alternatives], warning } out.
export const recommendStrings = ({ vendorId, answers }) =>
  unwrap(api("/restringing/recommendations", { method: "POST", json: { vendor_id: vendorId, answers } }));

export const getClaimPreview = (token) =>
  unwrap(api(`/restringing/claim-links/${encodeURIComponent(token)}`));

export const claimRestringingOrder = (token) =>
  unwrap(api(`/player/restringing/claim-links/${encodeURIComponent(token)}`, {
    method: "POST",
  }));

export const captureVendorLead = (payload) =>
  unwrap(api("/restringing/vendor-leads", {
    method: "POST",
    json: payload,
  }));

export const listSavedPaymentMethods = () =>
  unwrap(api("/player/stripe/payment_method_list"));

// comp in the response: a discount code made the order free, so it is already paid and
// there is no client_secret. quizAnswers: the player's "Help me choose" answers when they
// ordered after it, for the shop.
export const createCheckoutOrder = ({ vendorId, items, paymentMethodId = null, discountCode = null, quizAnswers = null, points = 0, creditCents = 0 }) =>
  unwrap(api("/player/restringing/checkout", {
    method: "POST",
    json: {
      vendor_id: vendorId,
      items,
      ...(paymentMethodId ? { payment_method_id: paymentMethodId } : {}),
      ...(discountCode ? { discount_code: discountCode } : {}),
      ...(quizAnswers ? { quiz_answers: quizAnswers } : {}),
      // Points (whole reward blocks) and store credit toward the order.
      ...(points ? { points } : {}),
      ...(creditCents ? { credit_cents: creditCents } : {}),
    },
  }));

/**
 * The shop's add-ons and the order priced by the API (with any discount code), before
 * ordering, plus the player's points and credit at the shop and what using some of them
 * would leave to pay. Nothing is spent until the order is placed.
 */
export const quoteCheckout = ({ vendorId, items, discountCode = null, points = 0, creditCents = 0 }) =>
  unwrap(api("/player/restringing/quote", {
    method: "POST",
    json: {
      vendor_id: vendorId,
      items,
      ...(discountCode ? { discount_code: discountCode } : {}),
      ...(points ? { points } : {}),
      ...(creditCents ? { credit_cents: creditCents } : {}),
    },
  }));

// For the create-match screen: whether organising earns points, where, how many, and
// the player's balance there. { enabled: false } when match points are off.
export const getMatchPoints = () =>
  unwrap(api("/player/restringing/match-points"));

// The player's points and store credit at every shop they've used (profile).
export const listMyWallets = () =>
  unwrap(api("/player/restringing/wallets")).then((data) => data.wallets || []);

// The player's points and store credit at one shop, with recent history (shop page).
export const getMyWallet = (vendorId) =>
  unwrap(api(`/player/restringing/vendors/${encodeURIComponent(vendorId)}/wallet`)).then((data) => data.wallet || null);

// The player's saved rackets (most recently used first), and saving a new one. Adding one
// they already have under another spelling returns that racket.
export const listMyRackets = () =>
  unwrap(api("/player/restringing/rackets")).then((data) => data.rackets || []);

export const addMyRacket = (displayName) =>
  unwrap(api("/player/restringing/rackets", { method: "POST", json: { display_name: displayName } }))
    .then((data) => data.racket || null);

export const listMyOrders = () =>
  unwrap(api("/player/restringing/orders")).then((data) => data.orders || []);

// One of the player's orders: { order, items, vendor, points_to_earn } (ttp-api #530). Payment is
// checked with Stripe first, as for the list. 404 order_not_found when it isn't theirs.
export const getMyOrder = (orderId) =>
  unwrap(api(`/player/restringing/orders/${encodeURIComponent(orderId)}`));

// My strings: every racket strung and collected, with the player's rating, whether they've
// agreed to ratings being used, and their game profile.
export const listMyStrings = () =>
  unwrap(api("/player/restringing/strings"));

export const rateMyString = (orderItemId, body) =>
  unwrap(api(`/player/restringing/strings/${orderItemId}/rating`, { method: "PUT", json: body }))
    .then((data) => data.string);

// The string questions' answers (and swing and style), kept on the player's profile.
export const saveGameProfile = (answers) =>
  unwrap(api("/player/restringing/game-profile", { method: "POST", json: { answers } }))
    .then((data) => data.profile);

export const cancelOrder = (orderId) =>
  unwrap(api(`/player/restringing/orders/${orderId}/cancel`, {
    method: "POST",
    json: { reason: "player_cancelled_before_dropoff" },
  }));
