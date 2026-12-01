import { Link } from "react-router-dom";
import type { CircleActivityRow } from "./circleModel";

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/**
 * Home v3's "Your circle": up to three things people the player knows are doing (open
 * matches for now), Join where there's room, then "76 players to hit with near you". Replaces
 * home v2's "Players to hit with" carousel. Nothing when there's neither.
 */
export function YourCircle({
  rows,
  playersLine,
  playersHref,
  loading,
}: {
  rows: CircleActivityRow[];
  playersLine: string | null;
  playersHref: string;
  loading: boolean;
}) {
  if (loading && !rows.length && !playersLine) {
    return <section className="home-v3-section home-v3-league--loading" aria-label="Your circle" aria-busy="true" />;
  }
  if (!rows.length && !playersLine) return null;
  return (
    <section className="home-v3-section" aria-labelledby="home-v3-circle-title">
      <div className="home-v3-section__head">
        <h2 id="home-v3-circle-title">Your circle</h2>
        <Link to="/settings/profile?tab=circle">Manage</Link>
      </div>
      <div className="home-v3-panel">
        {rows.map((row) => (
          <div key={row.key} className="home-v3-circle__row">
            <Link className="home-v3-circle__main" to={row.href}>
              <span className="home-v3-avatar" aria-hidden="true">
                {row.avatarUrl ? <img src={row.avatarUrl} alt="" /> : row.initials}
              </span>
              <span className="home-v3-circle__text">
                <b>{row.title}</b>
                {row.detail ? <span>{row.detail}</span> : null}
              </span>
            </Link>
            {row.cta ? (
              <Link className="home-v3-btn home-v3-btn--primary home-v3-btn--small" to={row.href} aria-label={`${row.cta}: ${row.title}`}>
                {row.cta}
              </Link>
            ) : null}
          </div>
        ))}
        {playersLine ? (
          <Link className="home-v3-circle__players" to={playersHref}>
            <span className="home-v3-circle__dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span className="home-v3-circle__players-text">{playersLine}</span>
            <Chevron />
          </Link>
        ) : null}
      </div>
    </section>
  );
}
