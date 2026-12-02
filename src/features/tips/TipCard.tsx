import { Link, useLocation } from "react-router-dom";
import type { Tip } from "../../api/tips";
import { rememberTipOpener, tipOverlayState } from "./tipOverlay";
import { tipCardLine } from "./tipsModel";

/**
 * A tip's thumbnail (280×498, shown at half size) with "Doubles · 0:35" on it and a tick once
 * watched (80%, signed in), and its title under it. Opens the full-screen player over this
 * page.
 */
export function TipCard({ tip, to, className = "" }: { tip: Tip; to: string; className?: string }) {
  const location = useLocation();
  const line = tipCardLine(tip);
  const watched = Boolean(tip.progress?.completed);
  return (
    <Link
      className={`tip-card ${className}`.trim()}
      to={to}
      state={tipOverlayState(location)}
      onClick={(event) => rememberTipOpener(event.currentTarget)}
    >
      <span className="tip-card__thumb">
        <img src={tip.thumb_url} alt="" loading="lazy" width={140} height={249} />
        {line ? (
          <span className="tip-card__play" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
            {line}
          </span>
        ) : null}
        {watched ? (
          <span className="tip-card__done" role="img" aria-label="Watched">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
              <path d="M5 12l5 5 9-10" />
            </svg>
          </span>
        ) : null}
      </span>
      <span className="tip-card__title">{tip.title}</span>
    </Link>
  );
}
