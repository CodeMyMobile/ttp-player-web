// "Invite players" for a posted match (docs/Invite1–3): what the sheet says about the match,
// who can't be invited again, and its counts and lines. Pure, so it's tested.

import { matchFormatTitle, matchStart, matchTimeZone, matchVenueName } from "../matchDetails/matchDetailsModel";

type Row = Record<string, unknown>;

const positiveId = (value: unknown): number | null => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** GET /matches/:id as { match, participants, invitees } (some responses nest them in match). */
export interface MatchBundle {
  match: Row;
  participants: Row[];
  invitees: Row[];
}

export const bundleOf = (data: unknown): MatchBundle | null => {
  const root = (data && typeof data === "object" ? data : null) as Row | null;
  if (!root) return null;
  const match = (root.match && typeof root.match === "object" ? root.match : root) as Row;
  if (!positiveId(match.id)) return null;
  const list = (value: unknown) => (Array.isArray(value) ? (value as Row[]) : []);
  return {
    match,
    participants: list(root.participants).length ? list(root.participants) : list(match.participants),
    invitees: list(root.invitees).length ? list(root.invitees) : list(match.invitees),
  };
};

const participantId = (row: Row) =>
  positiveId(row.player_id) ?? positiveId(row.playerId) ?? positiveId(row.user_id) ?? positiveId((row.profile as Row | undefined)?.id) ?? null;

const inviteeId = (row: Row) => {
  const nested = [row.profile, row.player, row.invitee].filter((value): value is Row => Boolean(value) && typeof value === "object");
  return (
    positiveId(row.invitee_id) ??
    positiveId(row.inviteeId) ??
    positiveId(row.player_id) ??
    positiveId(row.playerId) ??
    positiveId(row.user_id) ??
    nested.map((value) => positiveId(value.id) ?? positiveId(value.player_id) ?? positiveId(value.user_id)).find((id) => id !== null) ??
    null
  );
};

const LEFT = /^(left|removed|cancel+ed|withdrawn|expired)$/i;

const DECLINED = /declin|reject/i;

/** The host and everyone in the match now. */
export const inMatchIds = (bundle: MatchBundle): Set<number> => {
  const ids = new Set<number>();
  const host = positiveId(bundle.match.host_id) ?? positiveId(bundle.match.hostId);
  if (host) ids.add(host);
  for (const row of bundle.participants) {
    const status = String(row.status ?? "");
    const id = participantId(row);
    if (id && !LEFT.test(status) && !/^(pending|invited)$/i.test(status) && !DECLINED.test(status)) ids.add(id);
  }
  return ids;
};

/** Everyone who said no to an invite to this match. */
export const declinedIds = (bundle: MatchBundle): Set<number> => {
  const ids = new Set<number>();
  for (const row of bundle.invitees) {
    const id = inviteeId(row);
    const status = String(row.status ?? row.invite_status ?? row.state ?? "");
    if (id && (DECLINED.test(status) || row.rejected === true)) ids.add(id);
  }
  return ids;
};

/**
 * Who isn't offered again: the host, everyone in the match, and everyone already invited,
 * whatever they answered (a "no" isn't asked twice).
 */
export const excludedIds = (bundle: MatchBundle): Set<number> => {
  const ids = inMatchIds(bundle);
  for (const row of bundle.participants) {
    const id = participantId(row);
    if (id && !LEFT.test(String(row.status ?? ""))) ids.add(id);
  }
  for (const row of bundle.invitees) {
    const id = inviteeId(row);
    if (id) ids.add(id);
  }
  return ids;
};

/** Open spots from the match's capacity, else its limit less who's in; null when unknown. */
export const spotsLeftOf = (bundle: MatchBundle): number | null => {
  const capacity = (bundle.match.capacity && typeof bundle.match.capacity === "object" ? bundle.match.capacity : null) as Row | null;
  const open = Number(capacity?.open);
  if (Number.isFinite(open)) return Math.max(0, open);
  const limit = Number(capacity?.limit ?? bundle.match.player_limit);
  if (!Number.isFinite(limit) || limit <= 0) return null;
  const inMatch = bundle.participants.filter((row) => participantId(row) && !LEFT.test(String(row.status ?? "")) && !/^(pending|invited|declined)$/i.test(String(row.status ?? ""))).length;
  return Math.max(0, limit - inMatch);
};

/** "1 spot left", "3 spots left", "Full". */
export const spotsLeftLabel = (spots: number) => (spots <= 0 ? "Full" : spots === 1 ? "1 spot left" : `${spots} spots left`);

/** "Sat 3:00 PM" on the venue's clock. */
export const dayTimeLabel = (match: Row): string | null => {
  const start = matchStart(match);
  if (!start) return null;
  const zone = matchTimeZone(match);
  const options = zone ? { timeZone: zone } : {};
  const day = new Intl.DateTimeFormat("en-US", { weekday: "short", ...options }).format(start);
  const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", ...options }).format(start);
  return `${day} ${clock}`;
};

/** The subline's first part: "Dingles · Sat 3:00 PM · Penmar Recreation Center" (the spots follow, in amber). */
export const matchLine = (match: Row) => [matchFormatTitle(match), dayTimeLabel(match), matchVenueName(match)].filter(Boolean).join(" · ");

/**
 * When more are picked than there are spots: "Inviting 3 for 1 spot: the first to say yes
 * gets it. The others can join the waitlist." Null when they all fit.
 */
export const overSpotsLine = (picked: number, spots: number): string | null => {
  if (picked <= spots) return null;
  if (spots <= 0) return "The match is full: anyone who says yes can join the waitlist.";
  if (spots === 1) return `Inviting ${picked} for 1 spot: the first to say yes gets it. The others can join the waitlist.`;
  return `Inviting ${picked} for ${spots} spots: the first ${spots} to say yes get them. The others can join the waitlist.`;
};

/** "Send 3 invites", "Send 1 invite", "Pick who to invite". */
export const sendLabel = (count: number) => (count ? `Send ${count} invite${count === 1 ? "" : "s"}` : "Pick who to invite");

/** The toast on the match page after sending. */
export const sentToast = (count: number) => `${count} invite${count === 1 ? "" : "s"} sent. We'll let you know when someone says yes.`;

// ---- Text a group (docs/Invite2) ----

/**
 * Who in a group gets the heads-up: not the host, not anyone in, not anyone who said no
 * (POST /notify doesn't skip them, so the sheet sends ids rather than the group), and not
 * anyone already texted about this match (the API never texts twice).
 */
export const groupRecipients = (
  members: number[],
  bundle: MatchBundle,
  texted: ReadonlySet<number>,
): { total: number; alreadyIn: number; saidNo: number; texted: number; ids: number[] } => {
  const inMatch = inMatchIds(bundle);
  const declined = declinedIds(bundle);
  const unique = [...new Set(members)];
  const ids = unique.filter((id) => !inMatch.has(id) && !declined.has(id) && !texted.has(id));
  return {
    total: unique.length,
    alreadyIn: unique.filter((id) => inMatch.has(id)).length,
    saidNo: unique.filter((id) => !inMatch.has(id) && declined.has(id)).length,
    texted: unique.filter((id) => !inMatch.has(id) && !declined.has(id) && texted.has(id)).length,
    ids,
  };
};

/** "10 players · 2 already in", plus who said no or was already texted when there are any. */
export const groupOptionLine = (counts: { total: number; alreadyIn: number; saidNo: number; texted: number }) =>
  [
    `${counts.total} player${counts.total === 1 ? "" : "s"}`,
    counts.alreadyIn ? `${counts.alreadyIn} already in` : null,
    counts.saidNo ? `${counts.saidNo} said no` : null,
    counts.texted ? `${counts.texted} already texted` : null,
  ]
    .filter(Boolean)
    .join(" · ");

/** The API sends at most 30 heads-ups per match. */
export const NOTIFY_LIMIT = 30;

/** "Text 8 players", "Text 1 player". */
export const textLabel = (count: number) => (count ? `Text ${count} player${count === 1 ? "" : "s"}` : "Nobody new to text");

const startForText = (match: Row): string | null => {
  const start = matchStart(match);
  if (!start) return null;
  const zone = matchTimeZone(match);
  const options = zone ? { timeZone: zone } : {};
  const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", ...options }).format(start);
  const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", ...options }).format(start);
  return `${day}, ${clock}`;
};

/**
 * The heads-up as the API writes it (ttp-api routes/matches.js POST /:id/notify): "Paul
 * thought you might want to join this match: Dingles, Dec 5, 3:00 PM at Penmar. Tap to view:
 * {link}". Each person's link is their own.
 */
export const notifyPreview = (match: Row, hostFirstName: string | null, link: string) => {
  const when = startForText(match);
  const format = String(match.match_format ?? "") || "Match";
  const place = String(match.location_text ?? "");
  return `${hostFirstName || "A player"} thought you might want to join this match: ${format}${when ? `, ${when}` : ""} at ${place}. Tap to view: ${link}`;
};
