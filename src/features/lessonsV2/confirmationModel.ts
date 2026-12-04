/** The booking confirmation (VITE_LESSONS_V2, docs/LessonDone.dc.html): its words and the calendar event. */
import type { ClassPack, ClassPage } from "../../api/lessonClasses";
import type { MatchCalendarEvent } from "../matchDetails/matchDetailsModel";
import { dollars } from "./lessonsListModel";
import type { PackToUse } from "./bookingSheetModel";

export const VENUE_TIME_ZONE = "America/Los_Angeles";

/**
 * A venue wall clock ("2026-12-03T20:00:00", no zone) as the real instant in `timeZone`. Works
 * out the zone's offset at that moment, so daylight saving is right.
 */
export const zonedWallToDate = (wall: string, timeZone = VENUE_TIME_ZONE): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(wall || "");
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (instant: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date(instant));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - instant;
  };
  // Twice: the offset at the guess, then at the corrected instant (exact across DST changes).
  let instant = asUtc - offsetAt(asUtc);
  instant = asUtc - offsetAt(instant);
  return new Date(instant);
};

/** The class as a calendar event (an hour long when it has no end). */
export const classCalendarEvent = (lesson: ClassPage["class"]): MatchCalendarEvent | null => {
  const start = lesson.starts_at ? zonedWallToDate(lesson.starts_at) : null;
  if (!start) return null;
  const end = (lesson.ends_at ? zonedWallToDate(lesson.ends_at) : null) ?? new Date(start.getTime() + 60 * 60 * 1000);
  return {
    title: lesson.coach.name ? `${lesson.title} with ${lesson.coach.name}` : lesson.title,
    start,
    end,
    location: [lesson.venue.name, lesson.venue.address].filter(Boolean).join(", "),
    description: "Booked on The Tennis Plan.",
    timeZone: VENUE_TIME_ZONE,
    uid: `lesson-${lesson.id}@thetennisplan.com`,
  };
};

/** The pack card: "Your 5-class pack · 4 left", and the classes used and left after this booking. */
export const packProgress = (pack: PackToUse, coachFirstName: string | null) => {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const expires = pack.expiresAt ? new Date(pack.expiresAt) : null;
  const expiry = expires && !Number.isNaN(expires.getTime()) ? `expires ${months[expires.getMonth()]} ${expires.getDate()}` : null;
  return {
    title: `Your ${pack.name}`,
    left: pack.left === 0 ? "All used" : `${pack.left} left`,
    segments: Array.from({ length: Math.min(pack.total, 20) }, (_, index) => (index < pack.used ? "used" : "left") as "used" | "left"),
    detail: [coachFirstName ? `Use them on any of ${coachFirstName}'s classes` : "Use them on any of this coach's classes", expiry]
      .filter(Boolean)
      .join(" · "),
  };
};

/**
 * The dark Garage card when the booking earned points; null when it earned none. A pack's are
 * credited as its payment is confirmed; a class's "Single" points once Stripe's payment
 * notice arrives, usually seconds later.
 */
export const garageCard = (reward: ClassPack["garage_reward"], source: "pack" | "class" = "pack") => {
  if (!reward || !(reward.points > 0)) return null;
  const use = `Use them on a restring, strings or a new racket. Valid for ${reward.expires_in_days} days.`;
  return {
    kicker: source === "pack" ? "Unlocked with your pack" : "Earned with this class",
    title: `${reward.points} points at ${reward.shop_name}`,
    body:
      source === "pack"
        ? `Worth ${dollars(reward.credit_cents)}, and they're in your wallet. ${use}`
        : `Worth ${dollars(reward.credit_cents)}. They go into your wallet once your payment clears. ${use}`,
  };
};

/** "3 spots left. Let them know you're going."; without a limit, just the second half. */
export const bringFriendLine = (spotsLeft: number | null): string =>
  spotsLeft === null || spotsLeft === undefined
    ? "Let them know you're going."
    : spotsLeft === 0
      ? "The class is full now, but they can join the waitlist."
      : `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left. Let them know you're going.`;
