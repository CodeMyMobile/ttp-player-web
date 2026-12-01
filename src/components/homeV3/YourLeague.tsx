import { Link } from "react-router-dom";
import type { LatestLine } from "./latestModel";
import { standingsHref, type HomeLeagueRow } from "./leagueModel";

/**
 * Home v3's "Your league": a row per league the player plays in, with their place in the
 * table, how far through the season they are, and Arrange (the league's dashboard, where
 * the arrange flow lives). Nothing when they're in no running league.
 */
export function YourLeague({ rows, loading, latest = [] }: { rows: HomeLeagueRow[]; loading: boolean; latest?: LatestLine[] }) {
  if (loading && !rows.length) {
    return <section className="home-v3-section home-v3-league home-v3-league--loading" aria-label="Your league" aria-busy="true" />;
  }
  if (!rows.length) return null;
  const title = rows.length === 1 ? "Your league" : "Your leagues";
  return (
    <section className="home-v3-section home-v3-league" aria-labelledby="home-v3-league-title">
      <div className="home-v3-section__head">
        <h2 id="home-v3-league-title">{title}</h2>
        <Link to={standingsHref(rows)}>Standings</Link>
      </div>
      <div className="home-v3-panel">
        {rows.map((row) => (
          <div key={row.id} className="home-v3-league__row">
            <Link className="home-v3-league__main" to={row.href}>
              {row.badge ? (
                <span className="home-v3-league__badge" aria-label={`${row.badge.place} ${row.badge.of}`}>
                  <b aria-hidden="true">{row.badge.place}</b>
                  <span aria-hidden="true">{row.badge.of}</span>
                </span>
              ) : null}
              <span className="home-v3-league__text">
                <b>{row.name}</b>
                {row.line ? <span>{row.line}</span> : null}
              </span>
            </Link>
            <Link className="home-v3-btn home-v3-btn--primary home-v3-btn--small" to={row.href} aria-label={`Arrange a match in ${row.name}`}>
              Arrange
            </Link>
          </div>
        ))}
        {latest.length ? (
          <div className="home-v3-latest">
            <span className="home-v3-latest__title">Latest</span>
            {latest.map((line) => (
              <Link key={line.key} className="home-v3-latest__line" to={line.href}>
                <b>{line.lead}</b> {line.rest}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
