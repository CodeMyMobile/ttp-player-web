import { Link } from "react-router-dom";
import type { Tip } from "../../api/tips";
import { durationLabel } from "./tipsModel";

/** A tip's thumbnail (280×498, shown at half size), its length on it, and its title under it. */
export function TipCard({ tip, to, className = "" }: { tip: Tip; to: string; className?: string }) {
  const length = durationLabel(tip.duration_seconds);
  return (
    <Link className={`tip-card ${className}`.trim()} to={to}>
      <span className="tip-card__thumb">
        <img src={tip.thumb_url} alt="" loading="lazy" width={140} height={249} />
        <span className="tip-card__play" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M8 5v14l11-7z" />
          </svg>
          {length}
        </span>
      </span>
      <span className="tip-card__title">{tip.title}</span>
    </Link>
  );
}
