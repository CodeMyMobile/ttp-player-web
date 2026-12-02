import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { rememberTipOpener, tipOverlayState } from "../../features/tips/tipOverlay";
import type { TipTeaser } from "../../features/tips/tipsModel";
import { buildMatchShareUrl } from "../../utils/shareLinks";
import type { UpNextCardModel, UpNextPlayers } from "./upNextModel";
import { WeatherIcon } from "./WeatherIcon";
import { Avatar } from "../Avatar";

const Check = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
    <path d="M5 12l5 5 9-10" />
  </svg>
);

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/** Overlapping faces (initials without a photo), "+N", an empty seat while spots are open, then the count. */
function PlayersRow({ players }: { players: UpNextPlayers }) {
  return (
    <>
      <span className="home-v3-upnext__faces" role="img" aria-label={players.ariaLabel}>
        {players.avatars.map((avatar) => (
          <Avatar key={avatar.key} className="home-v3-upnext__face" name={avatar.name} src={avatar.photoUrl} id={avatar.id} size={28} decorative />
        ))}
        {players.more ? (
          <span className="home-v3-upnext__face home-v3-upnext__face--more" aria-hidden="true">+{players.more}</span>
        ) : null}
        {players.open > 0 ? <span className="home-v3-upnext__face home-v3-upnext__face--open" aria-hidden="true" /> : null}
      </span>
      <span className="home-v3-upnext__count" aria-hidden="true">
        <strong>{players.countText}</strong>
        {players.restText}
      </span>
    </>
  );
}

/**
 * Home v3's "Up next": a light lavender card with what's next, "You're in", the time, the
 * venue and forecast, then for a match who's in (faces and "7 of 8 in · 1 spot left", which
 * opens the match's player list). Share (Invite for the host) while a match has spots open,
 * else Directions alone, full width. "Then …" for the booking after it. Nothing booked this
 * week: a short line and Find a game.
 */
/**
 * A tip to watch before the match: its thumbnail, "Before Saturday · 0:35 tip", the title and
 * a play icon; one button that opens the full-screen player at that tip.
 */
function TipTeaserRow({ teaser }: { teaser: TipTeaser }) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <button
      type="button"
      className="home-v3-upnext__tip"
      onClick={(event) => {
        rememberTipOpener(event.currentTarget);
        navigate(`/tips/${teaser.tip.slug}`, { state: tipOverlayState(location) });
      }}
    >
      <img className="home-v3-upnext__tip-thumb" src={teaser.tip.thumb_url} alt="" width={30} height={53} />
      <span className="home-v3-upnext__tip-text">
        <span className="home-v3-upnext__tip-line">{teaser.line}</span>
        <span className="home-v3-upnext__tip-title">{teaser.tip.title}</span>
      </span>
      <svg className="home-v3-upnext__tip-play" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <path d="M10 8l6 4-6 4z" fill="#fff" />
      </svg>
    </button>
  );
}

export function UpNextCard({ card, loading, teaser = null }: { card: UpNextCardModel | null; loading: boolean; teaser?: TipTeaser | null }) {
  const [shareNote, setShareNote] = useState("");

  if (loading && !card) {
    return <section className="home-v3-upnext home-v3-upnext--loading" aria-label="Up next" aria-busy="true" />;
  }
  if (!card) {
    return (
      <section className="home-v3-upnext home-v3-upnext--empty" aria-label="Up next">
        <span className="home-v3-upnext__label">Up next</span>
        <p className="home-v3-upnext__detail">Nothing booked this week.</p>
        <div className="home-v3-upnext__actions">
          <Link className="home-v3-btn home-v3-btn--primary" to="/play">Find a game</Link>
        </div>
      </section>
    );
  }

  // The detail line: the venue (cut short with an ellipsis), then the forecast in full.
  const { before, weather } = card.detailParts;
  const detail = weather ? (
    <span className="home-v3-upnext__detail home-v3-upnext__detail--one">
      {before ? <span className="home-v3-upnext__venue">{before}</span> : null}
      {before ? <span className="home-v3-upnext__sep"> · </span> : null}
      <span className={`home-v3-wx${weather.warm ? " home-v3-wx--warm" : ""}`}>
        {weather.icon ? <WeatherIcon kind={weather.icon} /> : null}
        {weather.text}
      </span>
    </span>
  ) : card.detail ? (
    <span className="home-v3-upnext__detail home-v3-upnext__detail--one">
      <span className="home-v3-upnext__venue">{card.detail}</span>
    </span>
  ) : null;

  const share = async () => {
    if (!card.shareMatchId) return;
    const url = buildMatchShareUrl(card.shareMatchId);
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: card.label.replace("Up next · ", ""), text: `${card.when} · ${card.detail}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied");
    } catch (error) {
      // Closing the share sheet isn't an error worth showing.
      if ((error as { name?: string })?.name !== "AbortError") setShareNote("Couldn't share. Try again.");
    }
  };

  return (
    <section className="home-v3-upnext" aria-label="Up next">
      <div className="home-v3-upnext__top">
        <span className="home-v3-upnext__label">{card.label}</span>
        <span className="home-v3-upnext__in"><Check /> You're in</span>
      </div>
      {card.href ? (
        <Link className="home-v3-upnext__body" to={card.href}>
          <span className="home-v3-upnext__when">{card.when}</span>
          {detail}
        </Link>
      ) : (
        <div className="home-v3-upnext__body">
          <span className="home-v3-upnext__when">{card.when}</span>
          {detail}
        </div>
      )}
      {card.players ? (
        card.playersHref ? (
          <Link className="home-v3-upnext__players" to={card.playersHref} state={{ focus: "players" }}>
            <PlayersRow players={card.players} />
          </Link>
        ) : (
          <div className="home-v3-upnext__players">
            <PlayersRow players={card.players} />
          </div>
        )
      ) : null}
      {teaser ? <TipTeaserRow teaser={teaser} /> : null}
      {card.shareMatchId || card.directionsUrl ? (
        <div className="home-v3-upnext__actions">
          {card.shareMatchId ? (
            <button type="button" className="home-v3-btn home-v3-btn--primary" onClick={() => void share()}>
              {card.shareLabel}
            </button>
          ) : null}
          {card.directionsUrl ? (
            <a className="home-v3-btn home-v3-btn--secondary" href={card.directionsUrl} target="_blank" rel="noopener noreferrer">
              Directions
            </a>
          ) : null}
        </div>
      ) : null}
      {shareNote ? <p className="home-v3-upnext__note" role="status">{shareNote}</p> : null}
      {card.then ? (
        card.then.href ? (
          <Link className="home-v3-upnext__then" to={card.then.href}>
            <span>{card.then.text}</span>
            <Chevron />
          </Link>
        ) : (
          <p className="home-v3-upnext__then"><span>{card.then.text}</span></p>
        )
      ) : null}
    </section>
  );
}
