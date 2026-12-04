import { isLessonsV2Enabled } from "./featureFlags";

/** Where Home's "Lessons" goes: the standalone class list with lessons v2, else Group lessons. */
export const lessonsHomePath = (lessonsV2 = isLessonsV2Enabled()): string => (lessonsV2 ? "/lessons" : "/group-lessons");

/**
 * A class from the lessons v2 list. Until the new class page ships this opens the existing
 * group lesson page.
 */
export const lessonClassPath = (id: number | string): string => `/group-lessons/${id}`;
