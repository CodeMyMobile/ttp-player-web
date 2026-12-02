// "Fill your match": short reasons for suggested players, phone numbers typed into the
// search, and who's been contacted with a friendly status (never raw values like sms_sent).
// Pure, so it's tested.

/**
 * The recommender's reasons, short: "Played together 10 times" -> "10 matches together",
 * "Plays at Penmar" -> "Penmar", "Lives nearby" -> "Nearby", "Level 4.5" -> "4.5". Two at most.
 */
export const shortReasons = (reasons: unknown): string | null => {
  const list = Array.isArray(reasons) ? reasons.filter((item): item is string => typeof item === "string" && Boolean(item.trim())) : [];
  const short = list.map((reason) => {
    const text = reason.trim();
    const times = /^played together (\d+) times$/i.exec(text);
    if (times) return `${times[1]} matches together`;
    if (/^played together once$/i.test(text)) return "1 match together";
    const plays = /^plays at (.+)$/i.exec(text);
    if (plays) return /^this court$/i.test(plays[1]) ? "Plays here" : plays[1];
    if (/^lives nearby$/i.test(text)) return "Nearby";
    const level = /^level (.+)$/i.exec(text);
    if (level) return level[1];
    return text;
  });
  return short.length ? short.slice(0, 2).join(" · ") : null;
};

/** A phone number typed into the search (10+ digits, only phone characters), as digits; else null. */
export const phoneFromQuery = (query: string): string | null => {
  const text = query.trim();
  if (!/^[+()\d\s.-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return text.startsWith("+") ? `+${digits}` : digits.length === 10 ? `+1${digits}` : `+${digits}`;
};

export type ContactStatus = "waiting" | "joined" | "declined";

export const CONTACT_STATUS_LABELS: Record<ContactStatus, string> = {
  waiting: "Texted · no reply yet",
  joined: "Joined",
  declined: "Declined",
};

export interface ContactInput {
  playerId: string | number | null;
  name: string;
  photo?: string | null;
  /** For an invite: "pending", "declined", "accepted"...; a heads-up text has none. */
  inviteStatus?: string | null;
}

export interface Contact {
  key: string;
  playerId: string | number | null;
  name: string;
  photo: string | null;
  status: ContactStatus;
}

const RANK: Record<ContactStatus, number> = { waiting: 0, declined: 1, joined: 2 };

/**
 * Everyone the host has contacted (heads-up texts and invites), once each, with the best news
 * we have: joined if they're in the match, declined if they said no, otherwise no reply yet.
 */
export const contactStatuses = (
  texted: ContactInput[],
  invited: ContactInput[],
  joinedIds: Array<string | number>,
): Contact[] => {
  const joined = new Set(joinedIds.map(String));
  const byKey = new Map<string, Contact>();
  const add = (input: ContactInput, fromInvite: boolean) => {
    const name = input.name.trim();
    if (!name) return;
    const key = input.playerId !== null && input.playerId !== undefined && String(input.playerId) ? `id:${input.playerId}` : `name:${name.toLowerCase()}`;
    const invite = String(input.inviteStatus ?? "").toLowerCase();
    let status: ContactStatus = "waiting";
    if (input.playerId !== null && input.playerId !== undefined && joined.has(String(input.playerId))) status = "joined";
    else if (fromInvite && /declin|reject/.test(invite)) status = "declined";
    else if (fromInvite && /accept|joined|confirm/.test(invite)) status = "joined";
    const current = byKey.get(key);
    if (!current || RANK[status] > RANK[current.status]) {
      byKey.set(key, { key, playerId: input.playerId ?? null, name, photo: input.photo ?? current?.photo ?? null, status });
    }
  };
  texted.forEach((input) => add(input, false));
  invited.forEach((input) => add(input, true));
  return [...byKey.values()];
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

/** "Federico, Sebastian, Grant +4" for everyone still to reply; null when nobody is. */
export const waitingSummary = (contacts: Contact[], shown = 3): string | null => {
  const waiting = contacts.filter((contact) => contact.status === "waiting").map((contact) => firstName(contact.name));
  if (!waiting.length) return null;
  const more = waiting.length - shown;
  return `${waiting.slice(0, shown).join(", ")}${more > 0 ? ` +${more}` : ""}`;
};

/** "Sebastian, Maria" for everyone who said no; null when nobody has. */
export const declinedSummary = (contacts: Contact[], shown = 3): string | null => {
  const declined = contacts.filter((contact) => contact.status === "declined").map((contact) => firstName(contact.name));
  if (!declined.length) return null;
  const more = declined.length - shown;
  return `${declined.slice(0, shown).join(", ")}${more > 0 ? ` +${more}` : ""}`;
};
