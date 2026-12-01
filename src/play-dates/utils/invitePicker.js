// The "Invite players" screen's rules, kept pure so they're tested: who can be picked, how
// a typed phone number becomes a text invite, the spots line, the send button and what a
// failed send says. The screen itself is components/InvitePlayersScreen.jsx.

const digitsOf = (value) => String(value ?? "").replace(/\D/g, "");

/** A search that's a phone number rather than a name: phone characters only, 10-15 digits. */
export const looksLikePhone = (value) => {
  const text = String(value ?? "").trim();
  if (!/^[+\d\s().-]+$/.test(text)) return false;
  const digits = digitsOf(text);
  return digits.length >= 10 && digits.length <= 15;
};

/** +13105550123 from "(310) 555-0123", "310.555.0123" or "+1 310 555 0123"; null when it isn't one. */
export const normalizePhone = (value) => {
  if (!looksLikePhone(value)) return null;
  const digits = digitsOf(value);
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return String(value).trim().startsWith("+") ? `+${digits}` : null;
};

/** (310) 555-0123 for US numbers, the number as given otherwise. */
export const formatPhone = (phone) => {
  const digits = digitsOf(phone);
  const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return local.length === 10 ? `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}` : String(phone ?? "");
};

export const playerIdOf = (player) => {
  const id = Number(player?.user_id ?? player?.id ?? player?.player_id);
  return Number.isFinite(id) && id > 0 ? id : null;
};

/** Rows that can be picked: a real id, not the host, not already in or invited, no repeats. */
export const pickableRows = (players, excludedIds) => {
  const excluded = excludedIds instanceof Set ? excludedIds : new Set(excludedIds || []);
  const seen = new Set();
  return (Array.isArray(players) ? players : []).filter((player) => {
    const id = playerIdOf(player);
    if (id === null || excluded.has(id) || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

export const initialsOf = (name) =>
  String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

/** "4 spots open", "1 spot open", "Match is full"; "· 6 selected" once something is picked. */
const spotsCount = (value) => (value === null || value === undefined || value === "" ? NaN : Number(value));

export const spotsLine = (openSpots, selectedCount = 0) => {
  const open = spotsCount(openSpots);
  const spots = !Number.isFinite(open)
    ? null
    : open <= 0
      ? "Match is full"
      : `${open} spot${open === 1 ? "" : "s"} open`;
  const picked = selectedCount > 0 ? `${selectedCount} selected` : null;
  return [spots, picked].filter(Boolean).join(" · ");
};

/** More picked than there are spots: allowed for now, shown as a gentle warning. */
export const isOverSpots = (openSpots, selectedCount) => {
  const open = spotsCount(openSpots);
  return Number.isFinite(open) && selectedCount > Math.max(open, 0);
};

export const sendLabel = (count) =>
  count > 0 ? `Send ${count} invite${count === 1 ? "" : "s"}` : "Select players to invite";

export const sentToast = (count) => `${count} invite${count === 1 ? "" : "s"} sent`;

/** The text invites as the API takes them: a first and last name are required. */
export const phonePayload = (contacts) =>
  (Array.isArray(contacts) ? contacts : []).map((contact) => ({
    phone: contact.phone,
    firstName: contact.firstName,
    lastName: contact.lastName,
  }));

/** First and last name for a text invite: both needed, no spaces in the first name (API rule). */
export const nameProblem = (firstName, lastName) => {
  const first = String(firstName ?? "").trim();
  const last = String(lastName ?? "").trim();
  if (!first || !last) return "Add their first and last name so we can set up their invite.";
  if (/\s/.test(first)) return "Put just their first name in the first box.";
  return null;
};

/**
 * What a failed send says, and which text invites caused it (they stay selected, like
 * everyone else: the API sends all or nothing, so nobody was invited).
 */
export const sendErrorOf = (error) => {
  const body = error?.response?.data || error?.data || error?.body || {};
  const code = body.error || body.code || error?.code || null;
  const phones = Array.isArray(body.details) ? body.details.map(String) : [];
  const numbers = phones.map(formatPhone).join(", ");
  if (code === "name_required_for_phone_invites") {
    return { message: `Add a first and last name for ${numbers || "each text invite"}, then send again. Nobody was invited yet.`, phones };
  }
  if (code === "invalid_phone_numbers") {
    return { message: `${numbers || "A phone number"} doesn't look right. Fix or remove it, then send again. Nobody was invited yet.`, phones };
  }
  return { message: "The invites didn't send. Check your connection and try again. Nobody was invited yet.", phones: [] };
};
