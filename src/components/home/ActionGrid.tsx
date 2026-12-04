import { Coins, GraduationCap, Trophy, Users, UserSearch, Wrench } from "lucide-react";
import { lessonsHomePath } from "../../utils/lessonsPaths";
import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { ANALYTICS_EVENTS, track } from "../../utils/analytics";

interface Shortcut {
  key: "coaches" | "lessons" | "leagues" | "players" | "restring";
  label: string;
  to: string;
  icon: LucideIcon;
}

// Five, one word each. Coaches goes to coach search, not the Coaches tab, which lists the
// coaches you already have. Lessons, Leagues and Players open that section of the Play tab
// (each section is its own page, utils/playSections); Restring is a service with no tab.
const SHORTCUTS: Shortcut[] = [
  { key: "coaches", label: "Coaches", to: "/find-coaches", icon: Users },
  { key: "lessons", label: "Lessons", to: "/group-lessons", icon: GraduationCap },
  { key: "leagues", label: "Leagues", to: "/leagues", icon: Trophy },
  { key: "players", label: "Players", to: "/find-players", icon: UserSearch },
  { key: "restring", label: "Restring", to: "/restring", icon: Wrench },
];

/**
 * Home's shortcut row: a white band under the header. restringBadge (points on home): a
 * small label on Restring, e.g. "Use points" when there's money off ready; it's in the
 * link's accessible name too, so it isn't only visual.
 */
export function ActionGrid({ restringBadge = null }: { restringBadge?: string | null } = {}) {
  return (
    <nav className="home-shortcuts" aria-label="Shortcuts">
      <div className="home-shortcuts__row">
        {SHORTCUTS.map((item) => (item.key === "lessons" ? { ...item, to: lessonsHomePath() } : item)).map(({ key, label, to, icon: Icon }) => (
          <Link
            key={key}
            className="home-shortcuts__item"
            to={to}
            aria-label={key === "restring" && restringBadge ? `${label}, ${restringBadge.toLowerCase()}` : undefined}
            onClick={() => track(ANALYTICS_EVENTS.homeShortcutTap, { item: key })}
          >
            <span className="home-shortcuts__tile" aria-hidden="true">
              <Icon size={24} strokeWidth={1.9} />
              {key === "restring" && restringBadge ? (
                // A coin in the tile's corner: the words ("Use points") don't fit in a 52px
                // tile, so they're in the link's accessible name above.
                <span className="home-shortcuts__badge" title={restringBadge}>
                  <Coins size={10} strokeWidth={2.5} />
                </span>
              ) : null}
            </span>
            <span className="home-shortcuts__label">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
