import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { homeShortcuts, type ShortcutKey } from "./shortcuts";
import { isShopV1Enabled } from "../../utils/featureFlags";

// The design's icons (docs/Refined.dc.html), each on its tint.
const ICONS: Record<ShortcutKey, ReactNode> = {
  restring: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <ellipse cx="10" cy="9" rx="6" ry="7" />
      <path d="M7 6.5l6 5M13 6.5l-6 5M14.5 14L21 20.5" />
    </svg>
  ),
  shop: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 8h14l-1 12H6z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  ),
  lessons: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M12 5v14M3 12h18M7 5v14M17 5v14" />
    </svg>
  ),
  coaches: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5M16 4.5l3-1" />
    </svg>
  ),
  leagues: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5c0 2.5 1.5 3.8 3 4M16 6h3c0 2.5-1.5 3.8-3 4M12 13v4M8.5 20h7" />
    </svg>
  ),
};

/** Home v3's shortcuts: one horizontally scrolling row of small icon-and-label links. */
export function ShortcutRow({ shopPath }: { shopPath: string | null }) {
  return (
    <nav className="home-v3-shortcuts" aria-label="Shortcuts">
      {homeShortcuts(shopPath, { shopV1: isShopV1Enabled() }).map((item) => (
        <Link key={item.key} to={item.to} className={`home-v3-shortcut home-v3-shortcut--${item.key}`}>
          <span className="home-v3-shortcut__icon">{ICONS[item.key]}</span>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
