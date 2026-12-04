// Home v3's shortcut row (VITE_HOME_V3): five links, each a tinted icon and a label. No
// selected state; each goes to its page.

import { SHOP_HOME_PATH } from "../../features/shop/shopPaths";
import { lessonsHomePath } from "../../utils/lessonsPaths";

export type ShortcutKey = "restring" | "shop" | "lessons" | "coaches" | "leagues";

export interface Shortcut {
  key: ShortcutKey;
  label: string;
  to: string;
}

/**
 * Restring, Shop, Lessons, Coaches, Leagues. Shop is the Garage's own page (from the points
 * data, e.g. /thetennisgarage), never a hardcoded slug; without it, Shop is left out. With the
 * Tennis Plan shop on (VITE_SHOP_V1), Shop always goes to /shop instead.
 */
export const homeShortcuts = (
  shopPath: string | null | undefined,
  { shopV1 = false }: { shopV1?: boolean } = {},
): Shortcut[] => {
  const garagePage = typeof shopPath === "string" && shopPath.startsWith("/") ? shopPath : null;
  const shop = shopV1 ? SHOP_HOME_PATH : garagePage;
  const items: (Shortcut | null)[] = [
    { key: "restring", label: "Restring", to: "/restring" },
    shop ? { key: "shop", label: "Shop", to: shop } : null,
    { key: "lessons", label: "Lessons", to: lessonsHomePath() },
    { key: "coaches", label: "Coaches", to: "/find-coaches" },
    { key: "leagues", label: "Leagues", to: "/leagues" },
  ];
  return items.filter((item): item is Shortcut => item !== null);
};
