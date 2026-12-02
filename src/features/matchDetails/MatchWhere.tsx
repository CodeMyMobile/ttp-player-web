import { useState } from "react";

import { buildApiUrl } from "../../api/config";
import { directionLinks, matchCoordinates, matchStreetAddress, matchVenueName } from "./matchDetailsModel";
import "./MatchDetails.css";

/**
 * The map image for a match (ttp-api /maps/matches/:id.png, Google Static Maps behind our key).
 * In production it goes through Netlify's image CDN, which keeps it at the edge.
 */
export const matchMapSrc = (matchId: string | number) => {
  const source = buildApiUrl(`/maps/matches/${matchId}.png`);
  if (!import.meta.env?.PROD || !/^https?:\/\//i.test(source)) return source;
  const params = new URLSearchParams({ url: source, w: "1280", h: "520", fit: "cover" });
  return `/.netlify/images?${params.toString()}`;
};

/**
 * Where: a small map with a pin (only when the match has coordinates, and hidden if it fails
 * to load), the venue's name and address, the host's note (courts, parking), and directions
 * in Apple Maps, Google Maps and Waze.
 */
export function MatchWhere({ match, note, noteLabel }: { match: Record<string, unknown>; note: string | null; noteLabel?: string }) {
  const [mapFailed, setMapFailed] = useState(false);
  const venue = matchVenueName(match);
  const address = matchStreetAddress(match);
  const links = directionLinks(match);
  const hasMap = Boolean(matchCoordinates(match)) && match.id !== undefined && match.id !== null && !mapFailed;
  if (!venue && !address) return null;

  return (
    <section id="match-where" className="md-where" aria-label="Where">
      {hasMap ? (
        <img
          className="md-where__map"
          src={matchMapSrc(String(match.id))}
          alt={`Map showing ${venue ?? address}`}
          loading="lazy"
          decoding="async"
          onError={() => setMapFailed(true)}
        />
      ) : null}
      <div className="md-where__body">
        <div className="md-where__place">
          {venue ? <span className="md-where__name">{venue}</span> : null}
          {address ? <span className="md-where__address">{address}</span> : null}
        </div>
        {note ? (
          <p className="md-where__note">
            {noteLabel ? <span className="md-where__note-label">{noteLabel}</span> : null}
            {note}
          </p>
        ) : null}
        {links ? (
          <div className="md-where__links">
            <a href={links.apple} target="_blank" rel="noopener noreferrer">
              Apple Maps
            </a>
            <a href={links.google} target="_blank" rel="noopener noreferrer">
              Google Maps
            </a>
            <a href={links.waze} target="_blank" rel="noopener noreferrer">
              Waze
            </a>
          </div>
        ) : null}
      </div>
    </section>
  );
}
