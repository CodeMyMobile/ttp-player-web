// Private match invites in the New match sheet (W5): who's picked, the counter, the waitlist
// wording, text invites (a first name is enough), and texts that didn't send (kept on this
// device so they can be sent again).

export type Invitee =
  | { kind: "player"; id: number; name: string; avatarUrl: string | null; ntrp: number | null }
  | { kind: "phone"; phone: string; firstName: string };

export const inviteeKey = (invitee: Invitee) => (invitee.kind === "player" ? `p${invitee.id}` : `t${invitee.phone}`);

/** "Federico Gagliardone" -> "Federico G."; a text invite is "Sam (text)". */
export const inviteeLabel = (invitee: Invitee) => {
  if (invitee.kind === "phone") return `${invitee.firstName} (text)`;
  const [first, ...rest] = invitee.name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first || "Player";
};

/** Whether what's typed is a phone number rather than a name: 7+ digits and little else. */
export const looksLikePhone = (text: string) => {
  const digits = text.replace(/\D/g, "");
  return digits.length >= 7 && digits.length >= text.replace(/[\s()+.-]/g, "").length - 1;
};

/** A US number as +1XXXXXXXXXX (10 digits, or 11 starting 1); others +digits; "" if too short. */
export const normalizePhone = (text: string) => {
  const digits = text.replace(/\D/g, "");
  if (digits.length < 10) return "";
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return `+${digits}`;
};

/** "+13105550142" -> "(310) 555-0142". */
export const formatPhone = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  const local = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  return local.length === 10 ? `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}` : phone;
};

/** Adds whoever isn't already picked. */
export const addInvitees = (current: Invitee[], more: Invitee[]) => {
  const seen = new Set(current.map(inviteeKey));
  const added = more.filter((invitee) => {
    const key = inviteeKey(invitee);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...current, ...added];
};

export const toggleInvitee = (current: Invitee[], invitee: Invitee) =>
  current.some((existing) => inviteeKey(existing) === inviteeKey(invitee))
    ? current.filter((existing) => inviteeKey(existing) !== inviteeKey(invitee))
    : [...current, invitee];

/** Spots besides the host. */
export const openSpots = (playerLimit: number) => Math.max(1, playerLimit - 1);

/** "4 more to go", "All spots covered", "2 more than spots". */
export const inviteProgress = (playerLimit: number, invited: number) => {
  const spots = openSpots(playerLimit);
  if (invited < spots) return `${spots - invited} more to go`;
  if (invited === spots) return "All spots covered";
  return `${invited - spots} more than spots`;
};

/** Paul's wording, for when more are invited than there are spots. */
export const waitlistLine = (playerLimit: number) =>
  `The first ${openSpots(playerLimit)} to say yes get in. After that, they can join the waitlist.`;

/** "Post and send 9 invites", "Post and send 1 invite", "Post match". */
export const postLabel = (invited: number) =>
  invited ? `Post and send ${invited} invite${invited === 1 ? "" : "s"}` : "Post match";

// ---- Texts that didn't send ----

export interface FailedText {
  phone: string;
  firstName: string;
  /** When it failed (ms). */
  at: number;
}

const FAILED_KEY = "ttp_failed_text_invites";
const FAILED_DAYS = 30;
const FAILED_MAX = 10;

const storage = () => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

/** The last 30 days' texts that didn't send, newest first. */
export const readFailedTexts = (now = Date.now()): FailedText[] => {
  try {
    const raw = JSON.parse(storage()?.getItem(FAILED_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((row) => row && typeof row.phone === "string" && typeof row.firstName === "string" && now - Number(row.at) < FAILED_DAYS * 86400000)
      .sort((a, b) => b.at - a.at);
  } catch {
    return [];
  }
};

const writeFailedTexts = (rows: FailedText[]) => {
  try {
    storage()?.setItem(FAILED_KEY, JSON.stringify(rows.slice(0, FAILED_MAX)));
  } catch {
    // Private mode: nothing to remember.
  }
};

export const rememberFailedText = (phone: string, firstName: string, now = Date.now()) =>
  writeFailedTexts([{ phone, firstName, at: now }, ...readFailedTexts(now).filter((row) => row.phone !== phone)]);

export const forgetFailedText = (phone: string) => writeFailedTexts(readFailedTexts().filter((row) => row.phone !== phone));

// ---- Who to suggest: people played or hit with ----

export interface PartnerRow {
  invitee: Invitee & { kind: "player" };
  /** Matches played together; 0 for someone only hit with. */
  together: number;
  hit: boolean;
}

const PLAYED_SHOWN = 8;
const HIT_SHOWN = 6;

/**
 * The invite step's suggestions: the people played with most (top 8), then people only hit
 * with (an accepted hit request), most recent first (top 6). Someone both played and hit with
 * is listed once, with both.
 */
export const partnerRows = (
  played: { invitee: Invitee & { kind: "player" }; together: number }[],
  connections: { id: number; full_name: string; profile_picture: string | null; hit_connected: boolean }[],
): PartnerRow[] => {
  const hitIds = new Set(connections.filter((row) => row.hit_connected).map((row) => row.id));
  const top = [...played].sort((a, b) => b.together - a.together).slice(0, PLAYED_SHOWN);
  const shown = new Set(top.map((row) => row.invitee.id));
  const playedIds = new Set(played.map((row) => row.invitee.id));
  const hitOnly = connections
    .filter((row) => row.hit_connected && !playedIds.has(row.id) && !shown.has(row.id))
    .slice(0, HIT_SHOWN)
    .map((row) => ({
      invitee: { kind: "player" as const, id: row.id, name: row.full_name || "Player", avatarUrl: row.profile_picture, ntrp: null },
      together: 0,
      hit: true,
    }));
  return [...top.map((row) => ({ ...row, hit: hitIds.has(row.invitee.id) })), ...hitOnly];
};

/** "10 matches together · Hit together", "1 match together", "Hit together". */
export const partnerDetail = (row: PartnerRow) =>
  [row.together ? `${row.together} match${row.together === 1 ? "" : "es"} together` : null, row.hit ? "Hit together" : null]
    .filter(Boolean)
    .join(" · ");
