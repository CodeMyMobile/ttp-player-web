// Filling a match: short reasons for suggested players, and the host's Invites list (invites
// and heads-up texts together, each with a friendly status, never raw values like sms_sent).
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

// ---- The host's Invites list (docs/Invite3) ----

export type InviteTone = "waiting" | "problem" | "waitlisted" | "joined" | "declined";

export interface InviteListInput {
  playerId: string | number | null;
  name: string;
  photo?: string | null;
  /** The invite's or text's status as the API has it: "pending", "declined", "sms_sent"... */
  status?: string | null;
  /** When it went (an invite's created_at, a text's sent_at). */
  at?: string | null;
  /** The API says this invitee is in the match. */
  joined?: boolean;
  /** An invite's id, for its Nudge. */
  inviteId?: string | number | null;
  /** When the host last nudged this invite (the host's GET /matches/:id has it). */
  nudgedAt?: string | null;
}

export interface InviteListRow {
  key: string;
  playerId: string | number | null;
  name: string;
  photo: string | null;
  label: string;
  tone: InviteTone;
  /**
   * An unanswered invite: { inviteId, wait: null } when it can be nudged now, or wait = "Nudged
   * 3h ago" within a day of the last nudge. Null for anything else.
   */
  nudge: { inviteId: string | number; wait: string | null } | null;
}

/** The API allows one nudge a day per invite. */
export const NUDGE_GAP_HOURS = 24;

/** "just now", "5 min ago", "3h ago", "yesterday", "4 days ago", then "Nov 28". */
export const timeAgo = (at: string | null | undefined, now = new Date()): string | null => {
  if (!at) return null;
  const then = new Date(at);
  if (Number.isNaN(then.getTime())) return null;
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  return then.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

// The best news wins when someone was both invited and texted.
const RANK: Record<InviteTone, number> = { problem: 0, waiting: 1, declined: 2, waitlisted: 3, joined: 4 };
const ORDER: Record<InviteTone, number> = { waiting: 0, problem: 1, waitlisted: 2, joined: 3, declined: 4 };

/**
 * Everyone the host has invited or texted, once each: "Joined", "Waitlisted", "Can't make it",
 * "Invited · 5 min ago", "Texted · no reply yet", or "Text didn't send" / "No mobile number"
 * when a heads-up couldn't go. Waiting first, newest first; "Can't make it" last.
 */
export const inviteList = (
  invites: InviteListInput[],
  texts: InviteListInput[],
  joinedIds: Array<string | number>,
  waitlistIds: Array<string | number>,
  now = new Date(),
): InviteListRow[] => {
  const joined = new Set(joinedIds.map(String));
  const waitlisted = new Set(waitlistIds.map(String));
  const rows = new Map<string, InviteListRow & { rank: number; time: number }>();
  const add = (input: InviteListInput, fromInvite: boolean) => {
    const name = input.name.trim();
    if (!name) return;
    const id = input.playerId !== null && input.playerId !== undefined && String(input.playerId) ? String(input.playerId) : null;
    const key = id ? `id:${id}` : `name:${name.toLowerCase()}`;
    const status = String(input.status ?? "").toLowerCase();
    let tone: InviteTone;
    let label: string;
    if ((id && joined.has(id)) || input.joined || /accept|joined|confirm/.test(status)) {
      tone = "joined";
      label = "Joined";
    } else if (id && waitlisted.has(id)) {
      tone = "waitlisted";
      label = "Waitlisted";
    } else if (/declin|reject/.test(status)) {
      tone = "declined";
      label = "Can't make it";
    } else if (fromInvite) {
      tone = "waiting";
      const ago = timeAgo(input.at, now);
      label = /expir/.test(status) ? "Invite expired" : ago ? `Invited · ${ago}` : "Invited";
    } else if (/fail/.test(status)) {
      tone = "problem";
      label = "Text didn't send";
    } else if (/missing_phone|no_phone/.test(status)) {
      tone = "problem";
      label = "No mobile number";
    } else {
      tone = "waiting";
      label = "Texted · no reply yet";
    }
    const time = input.at ? new Date(input.at).getTime() || 0 : 0;
    let nudge: InviteListRow["nudge"] = null;
    if (fromInvite && tone === "waiting" && /^(pending|)$/.test(status) && input.inviteId !== null && input.inviteId !== undefined) {
      const last = input.nudgedAt ? new Date(input.nudgedAt).getTime() : NaN;
      const recent = Number.isFinite(last) && now.getTime() - last < NUDGE_GAP_HOURS * 3600 * 1000;
      nudge = { inviteId: input.inviteId, wait: recent ? `Nudged ${timeAgo(input.nudgedAt, now)}` : null };
    }
    // An invite outranks a text at the same level of news.
    const rank = RANK[tone] * 2 + (fromInvite ? 1 : 0);
    const current = rows.get(key);
    if (!current || rank > current.rank) {
      rows.set(key, { key, playerId: input.playerId ?? null, name, photo: input.photo ?? current?.photo ?? null, label, tone, nudge, rank, time });
    }
  };
  texts.forEach((input) => add(input, false));
  invites.forEach((input) => add(input, true));
  return [...rows.values()]
    .sort((a, b) => ORDER[a.tone] - ORDER[b.tone] || b.time - a.time)
    .map(({ rank: _rank, time: _time, ...row }) => row);
};

/** The status card's line: "3 invited · waiting for a reply"; null when nobody's waiting. */
export const waitingLine = (rows: InviteListRow[]): string | null => {
  const waiting = rows.filter((row) => row.tone === "waiting").length;
  return waiting ? `${waiting} invited · waiting for a reply` : null;
};
