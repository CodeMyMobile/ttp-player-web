import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";

import { isLessonsV2Enabled } from "../utils/featureFlags";
import { activePlaySection, isPlaySectionsEnabled, playSections, rememberPlaySection } from "../utils/playSections";

import "./PlaySectionTabs.css";

/**
 * The Play tab's switcher, Matches · Lessons · Leagues · Players (Matches · Leagues · Lessons
 * with lessons v2), at the top of each of those
 * pages (utils/playSections). Draws nothing unless home v2 and My Week are both on.
 */
const PlaySectionTabs = () => {
  const { pathname } = useLocation();
  const enabled = isPlaySectionsEnabled();
  const active = enabled ? activePlaySection(pathname) : null;
  // Lessons v2: Play reopens on the section used last.
  useEffect(() => {
    if (active && isLessonsV2Enabled()) rememberPlaySection(active);
  }, [active]);
  if (!enabled) return null;

  return (
    <nav className="play-sections" aria-label="Play">
      {playSections().map((section) => (
        <Link
          key={section.key}
          to={section.path}
          className={`play-sections__item${section.key === active ? " is-active" : ""}`}
          aria-current={section.key === active ? "page" : undefined}
        >
          {section.label}
        </Link>
      ))}
    </nav>
  );
};

export default PlaySectionTabs;
