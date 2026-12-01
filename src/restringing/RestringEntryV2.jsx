import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, ClipboardList, Lightbulb, MapPin, RotateCcw, Search } from "lucide-react";
import { formatMoneyCents } from "./playerFlow.js";
import { bookableStrings } from "./booking/bookingModel.js";
import { QUIZ_QUESTIONS } from "./quizV2.js";
import {
  headerPointsLine,
  lastRestringOf,
  orderAgainCard,
  priceWithPointsCents,
  racketDisplayName,
  restringStatusRows,
  stringerListing,
  stringSetupLine,
} from "./entryV2.js";
import { estimatedReadyDate, formatShopDate, splitOrders } from "./myOrders.js";
import { getMyWallet, getVendorProfile, listMyRackets, listVendorStrings, listVendors } from "./restringingService.js";
import { vendorBookingPath } from "./vendorProfileRoutes.js";
import { useHomePoints } from "../features/points/useHomePoints";
import { isShopBookingV2Enabled } from "../utils/featureFlags";
import {
  DEFAULT_RADIUS_MILES,
  getStoredLocation,
  getStoredLocationRadius,
  requestLocationPicker,
  USER_LOCATION_CHANGED_EVENT,
} from "../utils/userLocation";
import RestringShopCard from "./RestringShopCard.jsx";
import "./RestringEntryV2.css";

// Each shop's Google rating, from its profile (cached by the API). Loaded after the list,
// so a slow lookup never holds the cards back; a card shows its rating once it's in.
function useShopRatings(vendors) {
  const [ratings, setRatings] = useState({});
  const key = vendors.map((vendor) => vendor.id).join(",");
  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    key.split(",").forEach((id) => {
      getVendorProfile(id)
        .then((profile) => {
          const rating = Number(profile?.google?.rating);
          if (!cancelled && Number.isFinite(rating) && rating > 0) setRatings((current) => ({ ...current, [id]: rating }));
        })
        .catch(() => {});
    });
    return () => { cancelled = true; };
  }, [key]);
  return ratings;
}

/**
 * The shops to list (see stringerListing for which, and why), each with how many strings it
 * has in stock. Loads again when the player changes their location, and on retry.
 */
function useNearbyStringers(tiers) {
  const [state, setState] = useState({ loading: true, error: false, mode: "all", radius: null, vendors: [], stringCounts: {} });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    window.addEventListener(USER_LOCATION_CHANGED_EVENT, retry);
    return () => window.removeEventListener(USER_LOCATION_CHANGED_EVENT, retry);
  }, [retry]);

  useEffect(() => {
    let cancelled = false;
    const position = getStoredLocation();
    const radius = position ? getStoredLocationRadius() ?? DEFAULT_RADIUS_MILES : null;
    setState((previous) => ({ ...previous, loading: true, error: false }));
    listVendors(position ? { lat: position.latitude, lng: position.longitude } : {})
      .then(async (rows) => {
        const { mode, vendors } = stringerListing(rows, { hasLocation: Boolean(position), radiusMiles: radius });
        const counts = await Promise.all(
          vendors.map((vendor) =>
            listVendorStrings({ vendorId: vendor.id })
              .then((data) => (Array.isArray(data?.catalog) ? bookableStrings(data.catalog, tiers).length : null))
              .catch(() => null),
          ),
        );
        if (cancelled) return;
        setState({
          loading: false,
          error: false,
          mode,
          radius,
          vendors,
          stringCounts: Object.fromEntries(vendors.map((vendor, index) => [vendor.id, counts[index]])),
        });
      })
      .catch(() => {
        // Not "no stringers nearby": we don't know, so say so and offer to try again.
        if (!cancelled) setState({ loading: false, error: true, mode: "all", radius, vendors: [], stringCounts: {} });
      });
    return () => {
      cancelled = true;
    };
    // Tiers arrive with the page; counting needs them.
  }, [attempt, tiers]);
  return { ...state, retry };
}

// The last order's shop's strings for its service, so the Order again price includes a
// string the shop has priced. Loading until they arrive; empty (the service's price) on error.
function useShopStrings(entry) {
  const vendorId = entry?.order?.vendor_id ?? null;
  const serviceTierId = entry?.item?.service_tier_id ?? null;
  const hasString = entry?.item?.string_id != null;
  const [state, setState] = useState({ key: "", loading: false, catalog: [] });
  const key = hasString && vendorId && serviceTierId ? `${vendorId}:${serviceTierId}` : "";
  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    setState({ key, loading: true, catalog: [] });
    listVendorStrings({ vendorId, serviceTierId })
      .then((data) => {
        if (!cancelled) setState({ key, loading: false, catalog: data?.catalog || [] });
      })
      .catch(() => {
        if (!cancelled) setState({ key, loading: false, catalog: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [key, serviceTierId, vendorId]);
  return state.key === key ? state : { loading: Boolean(key), catalog: [] };
}

/** Their saved rackets (player_rackets), most recently used first; empty when signed out. */
function useMyRackets(isAuthenticated) {
  const [rackets, setRackets] = useState([]);
  useEffect(() => {
    if (!isAuthenticated) {
      setRackets([]);
      return undefined;
    }
    let cancelled = false;
    listMyRackets()
      .then((rows) => { if (!cancelled) setRackets(Array.isArray(rows) ? rows : []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isAuthenticated]);
  return rackets;
}

/** Their points at one shop, for "$X with points" on Restring again. */
function useShopWallet(vendorId, isAuthenticated) {
  const [wallet, setWallet] = useState(null);
  useEffect(() => {
    if (!vendorId || !isAuthenticated) {
      setWallet(null);
      return undefined;
    }
    let cancelled = false;
    getMyWallet(vendorId)
      .then((next) => { if (!cancelled) setWallet(next); })
      .catch(() => { if (!cancelled) setWallet(null); });
    return () => { cancelled = true; };
  }, [vendorId, isAuthenticated]);
  return wallet;
}

// lucide has no tennis racket: a head and a handle, drawn like its icons.
const RacketIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <ellipse cx="14.5" cy="9.5" rx="6.5" ry="7" transform="rotate(45 14.5 9.5)" />
    <path d="M9.6 14.4 3.5 20.5" />
    <path d="M11 8.5l5 5M13.5 6l5 5M9 11.5l3.5 3.5" opacity="0.55" />
  </svg>
);

/** The racket on the card: its last setup is what Reorder books, as the saved racket. */
const racketIdFor = (item, rackets) => {
  if (item?.player_racket_id != null) return item.player_racket_id;
  const key = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return rackets.find((row) => key(row.display_name) && key(row.display_name) === key(item?.racket_make_model))?.id ?? null;
};

const STATUS_ROWS_SHOWN = 2;

/**
 * The redesigned restring entry (VITE_RESTRING_V2): Order again, the two ways in, Stringers
 * near you, and My orders. Choosing and paying stay in RestringingPlayerFlow.
 */
export default function RestringEntryV2({ tiers, orders, isAuthenticated, busy, onKnow, onHelp, onOrders, onReorder }) {
  const navigate = useNavigate();
  const points = useHomePoints({ enabled: Boolean(isAuthenticated) });
  const rackets = useMyRackets(isAuthenticated);
  // "Other racket? Choose": null is their most recent restring, whichever racket.
  const [chosenRacket, setChosenRacket] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const entry = lastRestringOf(orders, chosenRacket);
  const againCatalog = useShopStrings(entry);
  const card = orderAgainCard(entry, tiers, againCatalog.catalog);
  const shopWallet = useShopWallet(entry?.order?.vendor_id ?? null, isAuthenticated);
  const withPoints = card && !againCatalog.loading ? priceWithPointsCents(card.priceCents, shopWallet) : null;
  const statusRows = useMemo(
    () => restringStatusRows(orders, rackets, (order) => estimatedReadyDate(order)),
    [orders, rackets],
  );
  const subtitle = headerPointsLine(points.wallet) || "Fresh strings, from a stringer near you.";
  // Reorder opens the shop's booking at Review with this setup filled in; nothing is ordered
  // until they tap Book there. Without the booking screen, the old in-page reorder.
  const reorderRacketId = entry ? racketIdFor(entry.item, rackets) ?? chosenRacket?.id ?? null : null;
  const bookingPath = entry ? vendorBookingPath({ name: entry.order.vendor_name }) : null;
  const reorderHref = bookingPath && isShopBookingV2Enabled()
    ? `${bookingPath}?start=review${reorderRacketId ? `&racket=${encodeURIComponent(reorderRacketId)}` : ""}`
    : null;
  const chooseRacket = (racket) => {
    setChosenRacket(racket);
    setPickerOpen(false);
  };
  const nearby = useNearbyStringers(tiers);
  // Where "New restring" books: the shop they last used, else the first stringer listed.
  const newShop = (entry && nearby.vendors.find((vendor) => Number(vendor.id) === Number(entry.order.vendor_id))) || nearby.vendors[0] || null;
  const newPath = isShopBookingV2Enabled() ? vendorBookingPath(newShop) : null;
  const inStock = newShop ? nearby.stringCounts[newShop.id] : null;
  const ratings = useShopRatings(nearby.vendors);
  const pastCount = splitOrders(orders).past.length;

  return (
    <div className="rsx">
      <header className="rsx-title">
        <h1>Restring</h1>
        <p>{subtitle}</p>
      </header>

      {statusRows.length ? (
        <section className="rsx-status" aria-label="Restrings in progress">
          {statusRows.slice(0, STATUS_ROWS_SHOWN).map((row) => (
            <Link key={row.id} className={`rsx-status__row rsx-status__row--${row.tone}`} to={`/restring?screen=order&order=${row.id}`}>
              <span className="rsx-status__dot" aria-hidden="true" />
              <span className="rsx-status__text">
                <b>{row.title}</b>
                <span>{row.detail}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ))}
          {statusRows.length > STATUS_ROWS_SHOWN ? (
            <button type="button" className="rsx-status__more" onClick={onOrders}>
              +{statusRows.length - STATUS_ROWS_SHOWN} more
            </button>
          ) : null}
        </section>
      ) : null}

      {card || chosenRacket ? (
        <section className="rsx-again" aria-label="Restring again">
          <span className="rsx-again__label">
            <RotateCcw size={14} aria-hidden="true" /> Restring again
          </span>
          <span className="rsx-again__racket">
            <RacketIcon size={16} />
            {chosenRacket && !entry ? chosenRacket.display_name : racketDisplayName(entry?.item, rackets)}
          </span>
          {card ? (
            <>
              <b className="rsx-again__string">{stringSetupLine(entry.item)}</b>
              <span className="rsx-again__meta">
                {[card.date ? `Last strung ${card.date}` : "", card.shop].filter(Boolean).join(" · ")}
              </span>
              <div className="rsx-again__row">
                <span className="rsx-again__price">
                  <strong>{againCatalog.loading ? "" : formatMoneyCents(card.priceCents)}</strong>
                  {withPoints !== null ? <small>{formatMoneyCents(withPoints)} with points</small> : null}
                </span>
                {reorderHref ? (
                  <Link className="rsx-again__btn" to={reorderHref}>Reorder</Link>
                ) : (
                  <button type="button" className="rsx-again__btn" disabled={busy} onClick={() => onReorder(entry)}>
                    {busy ? "Loading…" : "Reorder"}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <span className="rsx-again__meta">Not restrung through The Tennis Plan yet.</span>
              <div className="rsx-again__row">
                <span />
                {isShopBookingV2Enabled() && vendorBookingPath(nearby.vendors[0]) ? (
                  <button
                    type="button"
                    className="rsx-again__btn"
                    onClick={() => navigate(`${vendorBookingPath(nearby.vendors[0])}?start=string&racket=${encodeURIComponent(chosenRacket.id)}`)}
                  >
                    Book
                  </button>
                ) : (
                  <button type="button" className="rsx-again__btn" onClick={onKnow}>Book</button>
                )}
              </div>
            </>
          )}
        </section>
      ) : null}

      {rackets.length > 1 && (card || chosenRacket) ? (
        <div className="rsx-rackets">
          <button
            type="button"
            className="rsx-rackets__toggle"
            aria-expanded={pickerOpen}
            aria-controls="rsx-racket-list"
            onClick={() => setPickerOpen(!pickerOpen)}
          >
            Other racket? <span>Choose</span>
          </button>
          {pickerOpen ? (
            <ul id="rsx-racket-list" className="rsx-rackets__list" aria-label="Your rackets">
              {rackets.map((racket) => {
                const last = lastRestringOf(orders, racket);
                const current = chosenRacket ? String(chosenRacket.id) === String(racket.id) : last && entry && last.order.id === entry.order.id && last.item === entry.item;
                return (
                  <li key={racket.id}>
                    <button type="button" className="rsx-rackets__row" aria-pressed={Boolean(current)} onClick={() => chooseRacket(racket)}>
                      <RacketIcon size={18} />
                      <span>
                        <b>{racket.display_name}</b>
                        <small>{last ? `${stringSetupLine(last.item)} · ${formatShopDate(last.order.picked_up_at || last.order.fulfilled_at || last.order.created_at)}` : "No restrings yet"}</small>
                      </span>
                      {current ? <span className="rsx-rackets__current">Showing</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}

      <section className="rsx-new" aria-labelledby="rsx-new-title">
        <h2 id="rsx-new-title">New restring</h2>
        <div className="rsx-new__list">
          {newPath ? (
            <Link className="rsx-new__row" to={`${newPath}?start=string`}>
              <span className="rsx-icon"><Search size={20} aria-hidden="true" /></span>
              <span className="rsx-new__text">
                <b>I know my string</b>
                <small>{Number(inStock) > 0 ? `Search ${inStock} in stock` : "Search what’s in stock"}</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ) : (
            <button type="button" className="rsx-new__row" onClick={onKnow}>
              <span className="rsx-icon"><Search size={20} aria-hidden="true" /></span>
              <span className="rsx-new__text">
                <b>I know my string</b>
                <small>Search what’s in stock</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
          {newPath ? (
            <Link className="rsx-new__row" to={`${newPath}?start=quiz`}>
              <span className="rsx-icon"><Lightbulb size={20} aria-hidden="true" /></span>
              <span className="rsx-new__text">
                <b>Help me choose</b>
                <small>{QUIZ_QUESTIONS.length} quick questions</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ) : (
            <button type="button" className="rsx-new__row" onClick={onHelp}>
              <span className="rsx-icon"><Lightbulb size={20} aria-hidden="true" /></span>
              <span className="rsx-new__text">
                <b>Help me choose</b>
                <small>4 quick questions</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      <section className="rsx-section" aria-labelledby="rsx-stringers-title">
        <h2 id="rsx-stringers-title">{nearby.vendors.length === 1 ? "Your stringer" : "Stringers near you"}</h2>
        {!nearby.loading && !nearby.error && nearby.mode === "all" ? (
          <div className="rsx-note">
            <MapPin size={18} aria-hidden="true" />
            <p>
              <b>Where do you play?</b>
              <span>Set your location to see stringers near you.</span>
            </p>
            <button type="button" className="rsx-note__btn" onClick={requestLocationPicker}>
              Set location
            </button>
          </div>
        ) : null}
        {!nearby.loading && nearby.mode === "nearest" ? (
          <div className="rsx-note">
            <MapPin size={18} aria-hidden="true" />
            <p>
              <b>No stringers within {nearby.radius} mi</b>
              <span>{nearby.vendors.length === 1 ? "Here’s the nearest one." : "Here are the nearest."}</span>
            </p>
            <button type="button" className="rsx-note__btn" onClick={requestLocationPicker}>
              Change area
            </button>
          </div>
        ) : null}
        {nearby.loading ? (
          <p className="rsx-muted">Finding stringers…</p>
        ) : nearby.error ? (
          <div className="rsx-note rsx-note--error" role="alert">
            <p>
              <b>Couldn’t load stringers</b>
              <span>Check your connection and try again.</span>
            </p>
            <button type="button" className="rsx-note__btn" onClick={nearby.retry}>
              Try again
            </button>
          </div>
        ) : nearby.vendors.length === 0 ? (
          <p className="rsx-muted">No stringers on The Tennis Plan yet.</p>
        ) : (
          nearby.vendors.map((vendor) => (
            <RestringShopCard
              key={vendor.id}
              vendor={vendor}
              rating={ratings[vendor.id] ?? null}
            />
          ))
        )}
      </section>

      {/* Past orders, slim; what's in progress is at the top. Signed out, it's where they sign in. */}
      {!isAuthenticated || pastCount > 0 ? (
        <button type="button" className="rsx-past" onClick={onOrders}>
          <ClipboardList size={18} aria-hidden="true" />
          <span>{isAuthenticated ? `Past orders · ${pastCount}` : "Past orders · Sign in to see them"}</span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
