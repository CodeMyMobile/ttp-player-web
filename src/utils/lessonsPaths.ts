import { isLessonsV2Enabled } from "./featureFlags";

/** Where Home's "Lessons" goes: the standalone class list with lessons v2, else Group lessons. */
export const lessonsHomePath = (lessonsV2 = isLessonsV2Enabled()): string => (lessonsV2 ? "/lessons" : "/group-lessons");

/** A class's lessons v2 page. Public, so a shared link opens without signing in. */
export const lessonClassPath = (id: number | string): string => `/lessons/classes/${id}`;

/**
 * The existing group lesson page, which still takes bookings until the lessons v2 booking sheet
 * replaces it.
 */
export const legacyClassPath = (id: number | string): string => `/group-lessons/${id}`;
