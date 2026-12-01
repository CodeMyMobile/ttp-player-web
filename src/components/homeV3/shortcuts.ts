// Home v3's shortcut row (VITE_HOME_V3): five links, each a tinted icon and a label. No
// selected state; each goes to its page.

export type ShortcutKey = "restring" | "shop" | "lessons" | "coaches" | "leagues";

export interface Shortcut {
  key: ShortcutKey;
  label: string;
  to: string;
}

/**
 * Restring, Shop, Lessons, Coaches, Leagues. Shop is the Garage's own page (from the points
 * data, e.g. /thetennisgarage), never a hardcoded slug; without it, Shop is left out.
 */
export const homeShortcuts = (shopPath: string | null | undefined): Shortcut[] => {
  const shop = typeof shopPath === "string" && shopPath.startsWith("/") ? shopPath : null;
  const items: (Shortcut | null)[] = [
    { key: "restring", label: "Restring", to: "/restring" },
    shop ? { key: "shop", label: "Shop", to: shop } : null,
    { key: "lessons", label: "Lessons", to: "/group-lessons" },
    { key: "coaches", label: "Coaches", to: "/find-coaches" },
    { key: "leagues", label: "Leagues", to: "/leagues" },
  ];
  return items.filter((item): item is Shortcut => item !== null);
};
