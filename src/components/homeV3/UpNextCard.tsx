import { useState } from "react";
import { Link } from "react-router-dom";
import { buildMatchShareUrl } from "../../utils/shareLinks";
import type { UpNextCardModel } from "./upNextModel";
import { WeatherIcon } from "./WeatherIcon";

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

/**
 * Home v3's "Up next": a light lavender card with what's next, "You're in", the time, one
 * detail line, "Share to fill" while a match has spots open (else Directions alone), and
 * "Then …" for the booking after it. Nothing booked this week: a short line and Find a game.
 */
export function UpNextCard({ card, loading }: { card: UpNextCardModel | null; loading: boolean }) {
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

  // The detail line, with the forecast (icon and coloured text) in its place.
  const { before, weather, after } = card.detailParts;
  const detail = weather ? (
    <span className="home-v3-upnext__detail">
      {before ? `${before} · ` : ""}
      <span className={`home-v3-wx${weather.warm ? " home-v3-wx--warm" : ""}`}>
        {weather.icon ? <WeatherIcon kind={weather.icon} /> : null}
        {weather.text}
      </span>
      {after ? ` · ${after}` : ""}
    </span>
  ) : card.detail ? (
    <span className="home-v3-upnext__detail">{card.detail}</span>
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
