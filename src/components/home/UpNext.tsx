import { Check, ChevronRight, Coins } from "lucide-react";
import { Link } from "react-router-dom";

import type { WeekDayItems } from "../../features/myWeek/types";
import { hostedMatchInfo } from "../../features/points/hostedMatch";
import { organiserStrip, type MatchPointsSummary } from "../../features/points/pointsMath";
import { buildUpNext } from "../../utils/homeUpNext";
import { toInitials } from "../../utils/suggestedPlayer";
import { PlayerPhoto } from "./PlayerPhoto";

interface UpNextProps {
  days: WeekDayItems[];
  loading: boolean;
  /** "My week" when the My Week tab exists, else the schedule. */
  weekHref: string;
  weekLabel: string;
  /** Scrolls to Play this week, for the empty state. */
  onFindSomething: () => void;
  /**
   * Points on home (VITE_HOME_POINTS): the match-points summary and the viewer, so a match
   * they're organising can say what it earns and put "Invite players" first while it has
   * open spots. Left out, the card is as before.
   */
  points?: { summary: MatchPointsSummary | null; viewerId: number | null } | null;
}

/**
 * "Up next": the next booked thing as a card, then the rest of the week as a short list.
 * Replaces the 7-day strip. The only home section with an empty state: an empty week is
 * worth saying, and the button below it is the way out.
 *
 * "Message players" isn't drawn: the app has no messaging yet.
 */
export function UpNext({ days, loading, weekHref, weekLabel, onFindSomething, points = null }: UpNextProps) {
  const { hero, rest } = buildUpNext(days, Date.now());
  const hosted = points && hero ? hostedMatchInfo(hero.item, points.viewerId) : null;
  const hasOpenSpots = Boolean(hosted && hosted.openSpots !== null && hosted.openSpots > 0);
  const earnStrip = hosted && hasOpenSpots ? organiserStrip(points?.summary, hosted) : null;
  const matchHref = hero?.item.href ?? weekHref;

  return (
    <section className="home-sec home-upnext" aria-labelledby="home-upnext-title" aria-busy={loading}>
      <div className="home-sec__head">
        <h2 id="home-upnext-title" className="home-sec__title">
          Up next
        </h2>
        <Link className="home-sec__link" to={weekHref}>
          {weekLabel}
        </Link>
      </div>

      {loading ? (
        <div className="home-card home-upnext__hero home-skeleton" aria-hidden="true">
          <span className="home-skeleton__line home-skeleton__line--short" />
          <span className="home-skeleton__line home-skeleton__line--big" />
          <span className="home-skeleton__line" />
        </div>
      ) : hero ? (
        <>
          <article className="home-card home-upnext__hero">
            <div className="home-upnext__top">
              <span className={`home-tag home-tag--${hero.tone}`}>{hero.tag}</span>
              <span className="home-chip home-chip--success">
                <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                You're in
              </span>
            </div>
            <Link className="home-upnext__main" to={hero.item.href ?? weekHref}>
              <span className="home-upnext__when">{hero.when}</span>
              <span className="home-upnext__title">{hero.title}</span>
              {hero.venue ? <span className="home-upnext__venue">{hero.venue}</span> : null}
            </Link>
            {hero.playersLabel ? (
              <div className="home-upnext__players">
                {hero.players.length ? (
                  <span className="home-upnext__faces" aria-hidden="true">
                    {hero.players.slice(0, 3).map((person, index) => (
                      <PlayerPhoto
                        key={person.id ?? `${person.name}-${index}`}
                        player={{ name: person.name, initials: toInitials(person.name), profileImageUrl: person.photoUrl ?? "" }}
                        size={28}
                      />
                    ))}
                  </span>
                ) : null}
                <span className="home-upnext__players-copy">
                  <span className="home-upnext__with">{hero.playersLabel}</span>
                  {hero.lineup ? <span className="home-upnext__lineup">{hero.lineup}</span> : null}
                </span>
              </div>
            ) : null}
            {earnStrip ? (
              <p className="home-upnext__earn">
                <Coins size={16} aria-hidden="true" />
                <span>{earnStrip}</span>
              </p>
            ) : null}
            {hasOpenSpots ? (
              // Organising with spots to fill: inviting is the job, directions can wait.
              <div className="home-upnext__actions">
                <Link className="home-btn home-btn--fill" to={matchHref}>
                  Invite players
                </Link>
                {hero.directionsUrl ? (
                  <a className="home-btn home-btn--outline" href={hero.directionsUrl} target="_blank" rel="noreferrer">
                    Directions
                  </a>
                ) : null}
              </div>
            ) : hero.directionsUrl ? (
              <div className="home-upnext__actions">
                <a className="home-btn home-btn--outline" href={hero.directionsUrl} target="_blank" rel="noreferrer">
                  Directions
                </a>
              </div>
            ) : null}
          </article>

          {rest.length ? (
            <ul className="home-card home-upnext__list">
              {rest.map((entry) => (
                <li key={entry.item.id}>
                  <Link className="home-upnext__row" to={entry.item.href ?? weekHref}>
                    <span className="home-upnext__date" aria-hidden="true">
                      <span className="home-upnext__dow">{entry.dayShort}</span>
                      <span className="home-upnext__dom">{entry.dayNumber}</span>
                    </span>
                    <span className="home-upnext__row-copy">
                      <span className="home-upnext__row-title">{entry.title}</span>
                      <span className="home-upnext__row-when">{entry.when}</span>
                    </span>
                    <ChevronRight className="home-upnext__chevron" size={18} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <div className="home-card home-upnext__empty">
          <p>Nothing booked this week.</p>
          <button type="button" className="home-btn home-btn--outline" onClick={onFindSomething}>
            Find something to play
          </button>
        </div>
      )}
    </section>
  );
}
