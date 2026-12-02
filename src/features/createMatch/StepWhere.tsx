import { Check, ChevronRight, MapPin, Search, X } from "lucide-react";
import Autocomplete from "react-google-autocomplete";

import type { MatchCreateContext } from "../../api/matchCreate";
import {
  MAX_PLACE_OPTIONS,
  courtTitle,
  nearbyDetail,
  samePlace,
  yourCourtDetail,
  type PlaceChoice,
} from "./createMatchModel";

type GooglePlace = {
  name?: string;
  formatted_address?: string;
  geometry?: { location?: { lat?: () => number; lng?: () => number } };
};

/** A Places pick as ours: its name (else its address) and where it is. */
const fromGoogle = (place: GooglePlace): PlaceChoice | null => {
  const label = (typeof place?.name === "string" ? place.name.trim() : "") || (place?.formatted_address ?? "").trim();
  if (!label) return null;
  const lat = place.geometry?.location?.lat?.();
  const lng = place.geometry?.location?.lng?.();
  return { location_text: label, latitude: typeof lat === "number" ? lat : null, longitude: typeof lng === "number" ? lng : null };
};

function CourtRow({
  title,
  detail,
  mine,
  picked,
  disabled,
  onPick,
}: {
  title: string;
  detail: string;
  mine: boolean;
  picked: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <button type="button" className={`nm-option${picked ? " nm-option--picked" : ""}`} aria-pressed={picked} disabled={disabled} onClick={onPick}>
      <span className={`nm-option__badge${mine ? " nm-option__badge--again" : ""}`} aria-hidden="true">
        <MapPin size={20} />
      </span>
      <span className="nm-option__text">
        <span className="nm-option__title">{title}</span>
        {detail ? <span className="nm-option__sub">{detail}</span> : null}
      </span>
      {picked ? (
        <Check className="nm-option__check" size={20} aria-hidden="true" />
      ) : (
        <ChevronRight className="nm-option__chevron" size={18} aria-hidden="true" />
      )}
    </button>
  );
}

/**
 * Step 3 "Where?": search (Google Places), the courts the host plays at, and courts nearby.
 * Tapping a court picks it (Next moves on). "+ Add another place option" switches to picking up
 * to 3: taps add or remove, and players pick one (the first pick locks it in).
 */
export function StepWhere({
  context,
  places,
  picking,
  onPicking,
  onPick,
  single = false,
}: {
  context: MatchCreateContext | null;
  places: PlaceChoice[];
  /** Taps add options rather than choosing the one place. */
  picking: boolean;
  onPicking: (picking: boolean) => void;
  onPick: (place: PlaceChoice) => void;
  /** One court only (a league match): no "+ Add another place option". */
  single?: boolean;
}) {
  const full = places.length >= MAX_PLACE_OPTIONS;
  const isPicked = (place: PlaceChoice) => places.some((existing) => samePlace(existing, place));
  const yours = context?.your_courts ?? [];
  const nearby = context?.nearby ?? [];
  const listed = (place: PlaceChoice) =>
    yours.some((court) => samePlace({ location_text: court.location_text, latitude: court.latitude, longitude: court.longitude }, place)) ||
    nearby.some((court) => samePlace({ location_text: court.name, latitude: court.latitude, longitude: court.longitude }, place));

  return (
    <div className="nm-when">
      {picking ? (
        <div className="nm-options">
          <p className="nm-options__note">
            {places.length ? (
              <>
                Players pick the option that works. <strong>The first pick locks it in.</strong>
              </>
            ) : (
              `Tap up to ${MAX_PLACE_OPTIONS} courts for players to choose from.`
            )}
          </p>
          {places.length ? (
            <div className="nm-options__chips">
              {places.map((place) => {
                const label = courtTitle(place.location_text);
                return (
                  <span key={place.location_text} className="nm-chip">
                    <span className="nm-chip__main">{label}</span>
                    <button type="button" className="nm-chip__remove" onClick={() => onPick(place)} aria-label={`Remove ${label}`}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  </span>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      <label className="nm-search">
        <Search size={18} className="nm-search__icon" aria-hidden="true" />
        <Autocomplete
          apiKey={import.meta.env.VITE_GOOGLE_API_KEY}
          onPlaceSelected={(place: GooglePlace) => {
            const picked = fromGoogle(place);
            if (picked) onPick(picked);
          }}
          options={{ types: ["establishment"], fields: ["formatted_address", "geometry", "name"] }}
          className="nm-search__input"
          placeholder="Search courts or an address"
          aria-label="Search courts or an address"
        />
      </label>

      {context === null ? <p className="nm-muted">Finding your courts…</p> : null}

      {/* A place found by search isn't in the lists below: show it picked here. */}
      {!picking && places[0] && !listed(places[0]) ? (
        <div className="nm-group">
          <p className="nm-group__label">Your pick</p>
          <CourtRow
            title={courtTitle(places[0].location_text)}
            detail={places[0].location_text}
            mine={false}
            picked
            disabled={false}
            onPick={() => {}}
          />
        </div>
      ) : null}

      {yours.length ? (
        <div className="nm-group">
          <p className="nm-group__label">Your courts</p>
          {yours.map((court) => {
            const place = { location_text: court.location_text, latitude: court.latitude, longitude: court.longitude };
            const picked = isPicked(place);
            return (
              <CourtRow
                key={court.location_text}
                title={courtTitle(court.location_text)}
                detail={yourCourtDetail(court)}
                mine
                picked={picked}
                disabled={picking && full && !picked}
                onPick={() => onPick(place)}
              />
            );
          })}
        </div>
      ) : null}

      {nearby.length ? (
        <div className="nm-group">
          <p className="nm-group__label">Nearby</p>
          {nearby.map((court) => {
            const place = { location_text: court.name, latitude: court.latitude, longitude: court.longitude };
            const picked = isPicked(place);
            return (
              <CourtRow
                key={court.id}
                title={court.name}
                detail={nearbyDetail(court)}
                mine={false}
                picked={picked}
                disabled={picking && full && !picked}
                onPick={() => onPick(place)}
              />
            );
          })}
        </div>
      ) : null}

      {context && !yours.length && !nearby.length ? <p className="nm-muted">Search for a court or an address above.</p> : null}

      {picking || single ? null : (
        <button type="button" className="nm-chip-add nm-when__add" onClick={() => onPicking(true)}>
          + Add another place option
        </button>
      )}
    </div>
  );
}
