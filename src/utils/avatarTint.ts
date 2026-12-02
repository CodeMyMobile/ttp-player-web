// Initials and a tint for a person without a photo (or whose photo fails to load), the same
// everywhere: the tint is picked from their id (else name), so a person keeps their colour.
// Pure, so it's tested.

/** Soft tints with dark text on them, all readable (contrast well over 4.5:1). */
export const AVATAR_TINTS = [
  { background: "#EDE9FE", color: "#5B21B6" }, // violet
  { background: "#DBEAFE", color: "#1E40AF" }, // blue
  { background: "#D1FAE5", color: "#065F46" }, // emerald
  { background: "#FEF3C7", color: "#92400E" }, // amber
  { background: "#FFE4E6", color: "#9F1239" }, // rose
  { background: "#E0F2FE", color: "#075985" }, // sky
  { background: "#ECFCCB", color: "#3F6212" }, // lime
  { background: "#E2E8F0", color: "#334155" }, // slate
] as const;

export type AvatarTint = (typeof AVATAR_TINTS)[number];

/** "Samuel Fox" -> "SF", "Ana" -> "AN", "" -> "?" would read as broken, so "·". */
export const avatarInitials = (name: string | null | undefined): string => {
  const words = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (!words.length) return "·";
  const first = [...words[0]][0] ?? "";
  if (words.length === 1) return [...words[0]].slice(0, 2).join("").toUpperCase();
  const last = [...words[words.length - 1]][0] ?? "";
  return `${first}${last}`.toUpperCase();
};

/** A small stable hash (FNV-1a), so the same seed always gets the same tint. */
const hash = (text: string) => {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
};

/** The tint for a person: from their id when there is one, else their name. */
export const avatarTint = (seed: string | number | null | undefined, name?: string | null): AvatarTint => {
  const key = seed !== null && seed !== undefined && String(seed).trim() ? `id:${seed}` : `name:${String(name ?? "").trim().toLowerCase()}`;
  return AVATAR_TINTS[hash(key) % AVATAR_TINTS.length];
};
