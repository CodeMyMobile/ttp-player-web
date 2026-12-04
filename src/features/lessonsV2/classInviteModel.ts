/** "Invite from my circle" for a class (VITE_LESSONS_V2): who to offer, and what happened. */
import type { ClassLevel } from "../../api/lessonClasses";
import type { CircleMember } from "../../utils/circleMembers";
import { classFitsRange, levelRange } from "./lessonsListModel";

export interface InviteCandidate {
  id: number;
  name: string;
  firstName: string;
  photo: string | null;
  /** Their level reaches the class's (the list's ± 0.5 rule); false when unknown. */
  fits: boolean;
  level: number | null;
}

const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;

/**
 * Players in the circle (not coaches), minus those already going: people whose level fits the
 * class first, then everyone else, each by name.
 */
export const inviteCandidates = (members: CircleMember[], classLevel: ClassLevel | null, goingIds: number[]): InviteCandidate[] => {
  const going = new Set(goingIds.map(Number));
  return members
    .filter((member) => member.role === "player" && !going.has(Number(member.id)))
    .map((member) => {
      const name = (member.full_name || "").trim() || "Player";
      const level = member.level === null || member.level === undefined ? null : Number(member.level);
      const range = levelRange(level);
      return {
        id: Number(member.id),
        name,
        firstName: firstOf(name),
        photo: member.profile_picture,
        fits: Boolean(range) && classFitsRange(classLevel, range),
        level,
      };
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits) || a.name.localeCompare(b.name));
};

export const matchesSearch = (candidate: InviteCandidate, query: string): boolean => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => candidate.name.toLowerCase().includes(word));
};

const names = (ids: number[], byId: Map<number, string>) => {
  const list = ids.map((id) => byId.get(id) || "Someone");
  if (list.length <= 2) return list.join(" and ");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
};

/** "Invited Ana and Bo. Cy's already booked. Di was invited before." */
export const inviteSummary = (
  result: { invited: number[]; already_invited: number[]; already_booked: number[] },
  byId: Map<number, string>,
): string => {
  const parts: string[] = [];
  if (result.invited.length) parts.push(`Invited ${names(result.invited, byId)}.`);
  if (result.already_booked.length) {
    parts.push(`${names(result.already_booked, byId)} ${result.already_booked.length === 1 ? "is" : "are"} already booked.`);
  }
  if (result.already_invited.length) {
    parts.push(`${names(result.already_invited, byId)} ${result.already_invited.length === 1 ? "was" : "were"} invited before.`);
  }
  return parts.join(" ") || "Nobody new to invite.";
};
