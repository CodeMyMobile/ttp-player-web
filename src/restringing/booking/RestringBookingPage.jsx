import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Check, ChevronLeft, Minus, Plus, Search, X } from "lucide-react";

import { useAuth } from "../../context/AuthContext.jsx";
import { useAuthDrawer } from "../../context/AuthDrawerContext.jsx";
import { isShopBookingV2Enabled } from "../../utils/featureFlags";
import RestringingPlayerFlow from "../RestringingPlayerFlow.jsx";
import StringQuizSheet from "../StringQuizSheet.jsx";
import {
  addMyRacket,
  getMyWallet,
  getVendorProfile,
  listMyOrders,
  listMyRackets,
  listServiceTiers,
  listVendorStrings,
  listVendors,
  recommendStrings,
  saveGameProfile,
} from "../restringingService.js";
import { collectionDetailsForPage } from "../vendorPage.js";
import { findVendorBySlug } from "../vendorProfileRoutes.js";
import {
  BOOKING_STEPS,
  FEEL_GROUPS,
  applyLastSetup,
  bookableStrings,
  bookingCheckoutItem,
  bookingDollars,
  bookingPriceCents,
  bookingSummary,
  bookingTaxCents,
  chosenCrosses,
  crossesStrings,
  bookingTier,
  chosenString,
  clearBookingDraft,
  displayPhone,
  feelGroupTiles,
  gaugesOf,
  lastSetupForRacket,
  lastSetupLabel,
  loadBookingDraft,
  parseTension,
  ownStringTier,
  readyByLabel,
  recentStrings,
  recommendedChoice,
  reviewTotals,
  saveBookingDraft,
  searchStrings,
  startFromLink,
  startingPoint,
  startingTension,
  stepComplete,
  stepTension,
  suggestedTension,
  stringsInGroup,
  tensionProblem,
  tensionGuide,
  walletBalance,
  tensionLabel,
  tensionNote,
} from "./bookingModel.js";
import "./RestringBooking.css";

/** The part of the screen the keyboard leaves visible, so the bar sits above it. */
const useVisibleViewport = () => {
  const [box, setBox] = useState(null);
  useEffect(() => {
    const viewport = typeof window !== "undefined" ? window.visualViewport : null;
    if (!viewport) return undefined;
    const update = () => setBox({ height: Math.round(viewport.height), top: Math.round(viewport.offsetTop) });
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return box;
};

const clean = (value) => String(value ?? "").trim();

/**
 * Book a restring at a shop (/<shop>/restring, VITE_SHOP_BOOKING_V2): four steps on one full
 * screen (racket, string, tension, review) with a bar that sums up the choices and the price.
 * Choices are kept for the tab, so signing in at Book loses nothing; Book hands the order to
 * the existing checkout (RestringingPlayerFlow), which takes payment, points and credit.
 */
export default function RestringBookingPage({ vendorSlug: directSlug = "" }) {
  const { vendorSlug: routeSlug = "" } = useParams();
  const slug = directSlug || routeSlug;
  const navigate = useNavigate();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const authDrawer = useAuthDrawer();
  const viewport = useVisibleViewport();
  const headingRef = useRef(null);

  const [vendor, setVendor] = useState(null);
  const [status, setStatus] = useState("loading");
  const [tiers, setTiers] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [rackets, setRackets] = useState(null);
  const [orders, setOrders] = useState([]);
  // Loaded yet: a link from the Restring page ("Reorder") needs the orders and strings first.
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [searchParams] = useSearchParams();
  const linkStart = searchParams.get("start");
  const linkRacket = searchParams.get("racket");
  const linkString = searchParams.get("string");
  // Focus the string search once, for "I know my string".
  const [focusSearch, setFocusSearch] = useState(false);
  // Open the quiz once the string step shows, for "Help me choose".
  const [quizFromLink, setQuizFromLink] = useState(false);
  // Their points and store credit at this shop, for Review (signed in only).
  const [wallet, setWallet] = useState(null);
  const [state, setState] = useState({});
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [savingRacket, setSavingRacket] = useState(false);
  // What's typed in the string search; not kept with the draft.
  const [stringQuery, setStringQuery] = useState("");
  // Pick by feel: null (the grid), a group's key, or "all"; and whether "Bring my own" is open.
  const [feelView, setFeelView] = useState(null);
  const [ownOpen, setOwnOpen] = useState(false);
  // The recommendation quiz: open, and its answer ({ choice } or { choice: null } when the
  // shop can't book what it picked).
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizResult, setQuizResult] = useState(null);
  // The crosses picker of a hybrid: its own search and group view.
  const [crossesQuery, setCrossesQuery] = useState("");
  const [crossesView, setCrossesView] = useState(null);
  // Tension "Advanced" (separate mains and crosses, any tension): null follows the default
  // (open for a hybrid, a split or an off-chip tension); true or false once they toggle it.
  const [advancedOpen, setAdvancedOpen] = useState(null);
  // Which typed tension boxes they've left, so a problem shows after typing, not during.
  const [tensionTouched, setTensionTouched] = useState({});

  // The shop, its services and its strings.
  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    listVendors()
      .then((vendors) => {
        const match = findVendorBySlug(vendors, slug);
        if (!match) return null;
        return getVendorProfile(match.id).then((profile) => profile || match).catch(() => match);
      })
      .then((profile) => {
        if (cancelled) return;
        setVendor(profile);
        setStatus(profile ? "ready" : "missing");
        if (!profile) return;
        listVendorStrings({ vendorId: profile.id })
          .then((data) => { if (!cancelled) setCatalog(Array.isArray(data?.catalog) ? data.catalog : []); })
          .catch(() => {})
          .finally(() => { if (!cancelled) setCatalogLoaded(true); });
      })
      .catch(() => { if (!cancelled) setStatus("missing"); });
    listServiceTiers()
      .then((rows) => { if (!cancelled) setTiers(Array.isArray(rows) ? rows : []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [slug]);

  // Their saved rackets, once we know who they are; none when signed out.
  useEffect(() => {
    if (authLoading) return undefined;
    if (!isAuthenticated) {
      setRackets([]);
      return undefined;
    }
    let cancelled = false;
    listMyRackets()
      .then((rows) => { if (!cancelled) setRackets(rows); })
      .catch(() => { if (!cancelled) setRackets([]); });
    return () => { cancelled = true; };
  }, [authLoading, isAuthenticated]);

  // Their past orders, for "Same as last time".
  useEffect(() => {
    if (authLoading) return undefined;
    if (!isAuthenticated) {
      setOrders([]);
      setOrdersLoaded(true);
      return undefined;
    }
    let cancelled = false;
    listMyOrders()
      .then((rows) => { if (!cancelled) setOrders(Array.isArray(rows) ? rows : []); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setOrdersLoaded(true); });
    return () => { cancelled = true; };
  }, [authLoading, isAuthenticated]);

  useEffect(() => {
    if (authLoading || !isAuthenticated || !vendor) {
      setWallet(null);
      return undefined;
    }
    let cancelled = false;
    getMyWallet(vendor.id)
      .then((next) => { if (!cancelled) setWallet(next); })
      .catch(() => { if (!cancelled) setWallet(null); });
    return () => { cancelled = true; };
  }, [authLoading, isAuthenticated, vendor]);

  // Where to start, once: a saved draft (carrying on to checkout if they were mid-Book), else
  // their one racket chosen and straight to the string.
  useEffect(() => {
    if (ready || !vendor || rackets === null) return;
    if (linkStart) {
      // A link from the Restring page: wait for what it needs, then start there, and tidy
      // the address so a refresh carries on from the draft instead.
      if (!ordersLoaded || !catalogLoaded || !tiers.length) return;
      const fromLink = startFromLink({ start: linkStart, racketId: linkRacket, stringId: linkString, rackets, orders, vendorId: vendor.id, tiers, catalog });
      if (fromLink) {
        setState(fromLink.state);
        setStep(fromLink.step);
        setFocusSearch(fromLink.focusSearch);
        setQuizFromLink(fromLink.openQuiz);
        setReady(true);
        navigate(`/${slug}/restring`, { replace: true });
        return;
      }
    }
    const draft = loadBookingDraft(vendor.id);
    const start = startingPoint({ draft, rackets });
    setState(start.state);
    setStep(start.step);
    setReady(true);
    if (draft?.pendingBook && isAuthenticated) setCheckout(true);
  }, [catalog, catalogLoaded, isAuthenticated, linkRacket, linkStart, linkString, navigate, orders, ordersLoaded, rackets, ready, slug, tiers, vendor]);

  // "I know my string": the search, focused once the string step is showing.
  useEffect(() => {
    if (!focusSearch || !ready || step !== 1) return;
    const input = document.querySelector(".rb-search__input");
    if (input) {
      input.focus();
      setFocusSearch(false);
    }
  }, [focusSearch, ready, step]);

  useEffect(() => {
    if (!quizFromLink || !ready || step !== 1) return;
    setQuizOpen(true);
    setQuizFromLink(false);
  }, [quizFromLink, ready, step]);

  useEffect(() => {
    if (ready && vendor && !checkout) saveBookingDraft(vendor.id, { step, state });
  }, [checkout, ready, state, step, vendor]);

  useEffect(() => {
    if (checkout && vendor) clearBookingDraft(vendor.id);
  }, [checkout, vendor]);

  // Each step's heading takes focus, so a screen reader starts there.
  useEffect(() => {
    // Not when the string search is about to take focus ("I know my string").
    if (ready && !(focusSearch && step === 1)) headingRef.current?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on a new step, not when the search flag clears
  }, [ready, step]);

  const ctx = useMemo(() => ({ tiers, catalog }), [tiers, catalog]);
  const strings = useMemo(() => bookableStrings(catalog, tiers), [catalog, tiers]);
  const update = useCallback((changes) => setState((previous) => ({ ...previous, ...changes })), []);
  // Strings they've had here before, as quick picks before they type.
  const recents = useMemo(
    () => (vendor ? recentStrings(orders, { vendorId: vendor.id, strings }) : []),
    [orders, strings, vendor],
  );
  // What this racket was last strung with here, if it can be booked again as it was.
  const lastSetup = useMemo(
    () => (vendor ? lastSetupForRacket(orders, { vendorId: vendor.id, racketId: state.racketId, racketName: state.racketName, tiers, catalog }) : null),
    [catalog, orders, state.racketId, state.racketName, tiers, vendor],
  );

  if (!isShopBookingV2Enabled()) return <Navigate to={`/${slug}`} replace />;

  const stepKey = BOOKING_STEPS[step].key;
  const tier = bookingTier(state, ctx);
  const string = chosenString(state, catalog);
  const priceCents = bookingPriceCents(state, ctx);
  const totals = reviewTotals({
    priceCents,
    taxCents: bookingTaxCents(state, ctx, vendor?.tax_rate),
    wallet,
    usePoints: state.usePoints,
    useCredit: state.useCredit,
  });
  // What they hold here, shown above the switches (signed in, with points or credit).
  const balance = walletBalance(wallet, totals);

  if (checkout && vendor && tier) {
    return (
      <RestringingPlayerFlow
        vendorSlug={slug}
        checkoutHandoff={{
          vendor,
          tierId: tier.id,
          item: bookingCheckoutItem(state, ctx),
          summary: [bookingSummary(state, ctx), clean(state.racketName)].filter(Boolean).join(" · "),
          // What they chose on Review; checkout starts with it.
          wallet: { points: totals.points, useCredit: totals.creditCents > 0 },
          onBack: () => setCheckout(false),
        }}
      />
    );
  }

  const close = () => navigate(`/${slug}`);
  const goTo = (index) => setStep(Math.min(Math.max(index, 0), BOOKING_STEPS.length - 1));

  const chooseString = (row, gauge) => {
    update({
      ownString: false,
      stringId: row.id,
      gauge,
      // The middle of this string's range, or last time's tension for this string.
      ...startingTension(row, state, lastSetup),
      // A new mains can't also be the crosses.
      ...(Number(state.crossesStringId) === Number(row.id) ? { crossesStringId: null, crossesGauge: null } : {}),
    });
    if (!state.hybrid) goTo(2);
  };

  // A hybrid's crosses: set, then on to tension (mains and crosses shown there).
  const chooseCrosses = (row, gauge) => {
    update({ crossesStringId: row.id, crossesGauge: gauge, tensionMode: "lbs" });
    goTo(2);
  };

  const book = () => {
    if (!vendor) return;
    if (isAuthenticated) {
      setCheckout(true);
      return;
    }
    saveBookingDraft(vendor.id, { step, state, pendingBook: true });
    authDrawer.openAuth({
      mode: "signup",
      reason: "Sign in to book your restring. Your choices are saved.",
      onSuccess: () => setCheckout(true),
      onDismiss: () => saveBookingDraft(vendor.id, { step, state }),
    });
  };

  const next = async () => {
    if (!stepComplete(stepKey, state, ctx)) return;
    if (stepKey === "review") {
      book();
      return;
    }
    // A racket they typed is saved to their rackets as they go on (signed in).
    if (stepKey === "racket" && isAuthenticated && !state.racketId && clean(state.racketName)) {
      setSavingRacket(true);
      try {
        const racket = await addMyRacket(clean(state.racketName));
        if (racket) update({ racketId: racket.id, racketName: racket.display_name });
      } catch {
        // Saved with the order instead.
      } finally {
        setSavingRacket(false);
      }
    }
    if (stepKey === "string" && !state.tensionMode) {
      update({ tensionMode: "lbs", tensionLbs: suggestedTension(string?.category ?? null).middleLbs });
    }
    goTo(step + 1);
  };

  const summary = bookingSummary(state, ctx);
  const taxNote = Number(vendor?.tax_rate) > 0 && priceCents !== null ? " + tax" : "";
  const canGoOn = ready && stepComplete(stepKey, state, ctx) && !savingRacket;
  const ownTier = ownStringTier(tiers);
  const readyBy = readyByLabel(vendor?.turnaround_days);
  const dropOff = collectionDetailsForPage(vendor?.collection_details);

  const heading = (text) => (
    <h2 ref={headingRef} tabIndex={-1} className="rb-heading">{text}</h2>
  );

  const racketStep = (
    <section aria-labelledby="rb-step-title">
      {heading("Which racket?")}
      {rackets?.length ? (
        <div role="radiogroup" aria-label="Your rackets" className="rb-list">
          {rackets.map((racket) => {
            const selected = Number(state.racketId) === Number(racket.id);
            return (
              <button
                key={racket.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`rb-row${selected ? " is-selected" : ""}`}
                onClick={() => update({ racketId: racket.id, racketName: racket.display_name })}
              >
                <span className="rb-row__main">{racket.display_name}</span>
                <span className="rb-radio" aria-hidden="true">{selected ? <Check size={14} strokeWidth={3} /> : null}</span>
              </button>
            );
          })}
        </div>
      ) : null}
      <label className="rb-field">
        <span className="rb-field__label">{rackets?.length ? "Add a racket" : "Your racket"}</span>
        <input
          type="text"
          autoComplete="off"
          placeholder="Babolat Pure Aero 98"
          value={state.racketId ? "" : state.racketName || ""}
          onChange={(event) => update({ racketId: null, racketName: event.target.value })}
          className="rb-input"
        />
        <span className="rb-field__hint">Make and model, so the stringer knows which racket is yours.</span>
      </label>
    </section>
  );

  // One string: name and one-line description on the left; price and gauge chips on the
  // right. A gauge (or the row, when there's only one) picks it and goes on to tension.
  const renderStringRow = (row, { forCrosses = false } = {}) => {
    const gauges = gaugesOf(row);
    const pick = forCrosses ? chooseCrosses : chooseString;
    const selected = forCrosses
      ? Number(state.crossesStringId) === Number(row.id)
      : !state.ownString && Number(state.stringId) === Number(row.id);
    const chosenGauge = forCrosses ? state.crossesGauge : state.gauge;
    // A crosses row shows what the hybrid would cost; a mains row, the string on its own.
    const price = forCrosses
      ? bookingPriceCents({ ...state, hybrid: true, crossesStringId: row.id, crossesGauge: gauges[0] }, ctx)
      : bookingPriceCents({ stringId: row.id, gauge: gauges[0] }, ctx);
    return (
      <li key={row.id} className={`rb-string${selected ? " is-selected" : ""}`}>
        <button
          type="button"
          className="rb-string__main"
          onClick={() => (gauges.length === 1 ? pick(row, gauges[0]) : undefined)}
          aria-label={gauges.length === 1 ? `${row.brand} ${row.name} ${gauges[0]}, ${bookingDollars(price)}` : undefined}
          tabIndex={gauges.length === 1 ? 0 : -1}
        >
          <span className="rb-string__name">{row.brand} {row.name}</span>
          {row.short_description ? <span className="rb-string__desc">{row.short_description}</span> : null}
        </button>
        <div className="rb-string__side">
          <span className="rb-price">{bookingDollars(price)}</span>
          <span className="rb-gauges" role="group" aria-label={`${row.name} gauges`}>
            {gauges.map((gauge) => (
              <button
                key={gauge}
                type="button"
                aria-pressed={selected && chosenGauge === gauge}
                className={`rb-chip${selected && chosenGauge === gauge ? " is-selected" : ""}`}
                onClick={() => pick(row, gauge)}
              >
                {gauge}
              </button>
            ))}
          </span>
        </div>
      </li>
    );
  };

  const finishQuiz = async (answers) => {
    setQuizOpen(false);
    // Kept on a signed-in player's profile, as the shop page does. Best effort.
    if (isAuthenticated) saveGameProfile(answers).catch(() => {});
    try {
      const result = await recommendStrings({ vendorId: vendor.id, answers });
      setQuizResult({ choice: recommendedChoice(result?.options?.[0], ctx) });
    } catch {
      setQuizResult({ choice: null });
    }
  };

  const query = stringQuery.trim();
  const results = query ? searchStrings(strings, query) : [];
  const shopPhone = displayPhone(vendor?.public_phone);
  const ownStringBlock = (
    ownTier ? (
      <div className={`rb-own${state.ownString ? " is-selected" : ""}`}>
        <button
          type="button"
          aria-pressed={Boolean(state.ownString)}
          className="rb-own__toggle"
          onClick={() => update({ ownString: !state.ownString, stringId: null, gauge: null })}
        >
          <span>Bring my own string</span>
          <span className="rb-price">{bookingDollars(ownTier.price_cents)}</span>
        </button>
        {state.ownString ? (
          <label className="rb-field">
            <span className="rb-field__label">Which string are you bringing?</span>
            <input
              type="text"
              autoComplete="off"
              placeholder="RPM Blast 17"
              value={state.ownStringText || ""}
              onChange={(event) => update({ ownStringText: event.target.value })}
              className="rb-input"
            />
          </label>
        ) : null}
      </div>
    ) : null
  );

  const strungOn = lastSetup?.strungAt
    ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(lastSetup.strungAt))
    : null;
  const crossesOptions = crossesStrings(strings, state.stringId);
  const crossesTerm = crossesQuery.trim();
  const crossesResults = crossesTerm ? searchStrings(crossesOptions, crossesTerm) : [];
  const mainsPicker = (
    <>
      {lastSetup ? (
        // Fills in last time's string and tension and goes straight to Review.
        <button
          type="button"
          className="rb-again"
          onClick={() => {
            update(applyLastSetup(state, lastSetup));
            goTo(3);
          }}
        >
          <span className="rb-again__eyebrow">Same as last time</span>
          <span className="rb-again__what">{lastSetupLabel(lastSetup, catalog)}</span>
          <span className="rb-again__meta">
            {[bookingDollars(bookingPriceCents(lastSetup, ctx)), strungOn ? `strung ${strungOn}` : null].filter(Boolean).join(" · ")}
          </span>
        </button>
      ) : null}
      <div className="rb-search">
        <Search size={18} aria-hidden="true" className="rb-search__icon" />
        <input
          type="search"
          inputMode="search"
          autoComplete="off"
          aria-label="Search strings"
          placeholder="Search strings, e.g. Hyper-G, RPM Blast"
          value={stringQuery}
          onChange={(event) => setStringQuery(event.target.value)}
          className="rb-input rb-search__input"
        />
      </div>
      {query ? (
        results.length ? (
          <ul className="rb-list" aria-label={`Strings matching ${query}`}>{results.map(renderStringRow)}</ul>
        ) : (
          <div className="rb-nomatch" role="status">
            <p className="rb-nomatch__title">No strings match “{query}”</p>
            {ownStringBlock}
            {shopPhone ? (
              <p className="rb-note">
                Looking for something else?{" "}
                {vendor?.sms_href ? <a className="rb-link" href={vendor.sms_href}>Text us at {shopPhone}</a> : `Text us at ${shopPhone}`}.
              </p>
            ) : null}
          </div>
        )
      ) : (
        feelView ? (
          // One group (cheapest first), or every string.
          <>
            <button type="button" className="rb-link rb-backlink" onClick={() => setFeelView(null)}>
              <ChevronLeft size={16} aria-hidden="true" /> All groups
            </button>
            <h3 className="rb-subheading">
              {feelView === "all" ? "All strings" : FEEL_GROUPS.find((group) => group.key === feelView)?.title}
            </h3>
            <ul className="rb-list" aria-label={feelView === "all" ? "All strings" : FEEL_GROUPS.find((group) => group.key === feelView)?.title}>
              {(feelView === "all" ? strings : stringsInGroup(strings, feelView, ctx)).map(renderStringRow)}
            </ul>
            {feelView !== "all" ? (
              <button type="button" className="rb-link" onClick={() => setFeelView("all")}>See all strings</button>
            ) : null}
          </>
        ) : (
          <>
            {recents.length ? (
              <>
                <h3 className="rb-subheading">Your recent strings</h3>
                <ul className="rb-list" aria-label="Your recent strings">{recents.map(renderStringRow)}</ul>
              </>
            ) : null}
            {quizResult ? (
              quizResult.choice ? (
                <div className="rb-again rb-again--static" aria-label="Recommended for you">
                  <span className="rb-again__eyebrow">Recommended for you</span>
                  <span className="rb-again__what">{quizResult.choice.string.brand} {quizResult.choice.string.name}</span>
                  {quizResult.choice.reasons.length ? <span className="rb-again__meta">{quizResult.choice.reasons.join(" ")}</span> : null}
                  <span className="rb-gauges" role="group" aria-label="Pick a gauge">
                    {quizResult.choice.gauges.map((gauge) => (
                      <button
                        key={gauge}
                        type="button"
                        className="rb-chip"
                        onClick={() => {
                          chooseString(quizResult.choice.string, gauge);
                          update({ tensionMode: "lbs", tensionLbs: quizResult.choice.tensionLbs, tensionCrossesLbs: null });
                        }}
                      >
                        {gauge}
                      </button>
                    ))}
                    <span className="rb-price">{bookingDollars(bookingPriceCents({ stringId: quizResult.choice.string.id, gauge: quizResult.choice.gauges[0] }, ctx))}</span>
                  </span>
                </div>
              ) : (
                <p className="rb-note">We couldn't match that to a string here. Pick by feel below, or ask the stringer.</p>
              )
            ) : null}
            <h3 className="rb-subheading">Or pick by feel</h3>
            <div className="rb-feel" role="list">
              {feelGroupTiles(strings, ctx).map((tile) => (
                <button key={tile.key} type="button" role="listitem" className="rb-feel__tile" onClick={() => setFeelView(tile.key)}>
                  <span className="rb-feel__title">{tile.title}</span>
                  {tile.fromCents !== null ? <span className="rb-feel__from">from {bookingDollars(tile.fromCents)}</span> : null}
                </button>
              ))}
            </div>
            <div className="rb-links">
              <button type="button" className="rb-link" onClick={() => setQuizOpen(true)}>Not sure? Get a recommendation</button>
              {ownTier ? (
                <button type="button" className="rb-link" aria-expanded={ownOpen || Boolean(state.ownString)} onClick={() => setOwnOpen((open) => !open)}>
                  Bring my own string
                </button>
              ) : null}
            </div>
            {ownOpen || state.ownString ? ownStringBlock : null}
          </>
        )
      )}
    </>
  );
  const crossesPanel = (
    <>
      <div className="rb-again rb-again--static rb-mains" aria-label="Mains">
        <span className="rb-again__eyebrow">Mains</span>
        <span className="rb-again__what">{string ? `${string.brand} ${string.name} ${state.gauge ?? ""}`.trim() : ""}</span>
        <button type="button" className="rb-link" onClick={() => update({ stringId: null, gauge: null, crossesStringId: null, crossesGauge: null })}>
          Change mains
        </button>
      </div>
      <h3 className="rb-subheading">Crosses</h3>
      <div className="rb-search">
        <Search size={18} aria-hidden="true" className="rb-search__icon" />
        <input
          type="search"
          inputMode="search"
          autoComplete="off"
          aria-label="Search strings for the crosses"
          placeholder="Search strings for the crosses"
          value={crossesQuery}
          onChange={(event) => setCrossesQuery(event.target.value)}
          className="rb-input rb-search__input"
        />
      </div>
      {crossesTerm ? (
        crossesResults.length ? (
          <ul className="rb-list" aria-label={`Crosses matching ${crossesTerm}`}>
            {crossesResults.map((row) => renderStringRow(row, { forCrosses: true }))}
          </ul>
        ) : (
          <p className="rb-note" role="status">No strings match “{crossesTerm}”.</p>
        )
      ) : crossesView ? (
        <>
          <button type="button" className="rb-link rb-backlink" onClick={() => setCrossesView(null)}>
            <ChevronLeft size={16} aria-hidden="true" /> All groups
          </button>
          <ul className="rb-list" aria-label="Crosses">
            {(crossesView === "all" ? crossesOptions : stringsInGroup(crossesOptions, crossesView, ctx))
              .map((row) => renderStringRow(row, { forCrosses: true }))}
          </ul>
          {crossesView !== "all" ? (
            <button type="button" className="rb-link" onClick={() => setCrossesView("all")}>See all strings</button>
          ) : null}
        </>
      ) : (
        <div className="rb-feel" role="list">
          {feelGroupTiles(crossesOptions, ctx).map((tile) => (
            <button key={tile.key} type="button" role="listitem" className="rb-feel__tile" onClick={() => setCrossesView(tile.key)}>
              <span className="rb-feel__title">{tile.title}</span>
              <span className="rb-feel__from">{tile.count} {tile.count === 1 ? "string" : "strings"}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
  const stringStep = (
    <section>
      {heading("Which string?")}
      {state.racketName ? (
        <p className="rb-context">
          For your {state.racketName}
          <button type="button" className="rb-link" onClick={() => goTo(0)}>Change</button>
        </p>
      ) : null}
      {state.hybrid && string ? crossesPanel : mainsPicker}
      {!state.ownString ? (
        <label className={`rb-toggle rb-toggle--hybrid${state.hybrid ? " is-on" : ""}`}>
          <input
            type="checkbox"
            role="switch"
            checked={Boolean(state.hybrid)}
            onChange={(event) => update(
              event.target.checked
                ? { hybrid: true }
                : { hybrid: false, crossesStringId: null, crossesGauge: null, tensionCrossesLbs: null },
            )}
          />
          <span className="rb-toggle__track" aria-hidden="true"><span /></span>
          <span className="rb-toggle__text">
            Different string for crosses
            <small>A hybrid: priced as the labour plus half of each string.</small>
          </span>
        </label>
      ) : null}
    </section>
  );

  const tensionCategory = state.ownString ? null : string?.category ?? null;
  const { middleLbs } = suggestedTension(tensionCategory);
  // Separate mains and crosses open by themselves for a hybrid or a split they already have.
  const splitNow = parseTension(state.tensionCrossesLbs) !== null && parseTension(state.tensionCrossesLbs) !== parseTension(state.tensionLbs);
  const showAdvanced = advancedOpen ?? (Boolean(state.hybrid && state.crossesStringId) || splitNow);
  const stringerDecides = state.tensionMode === "stringer";
  // Last time's tension, when it's that same setup again.
  const lastTension = lastSetup && lastSetup.tensionMode === "lbs" && (
    state.ownString
      ? lastSetup.ownString
      : Number(lastSetup.stringId) === Number(state.stringId) && Boolean(lastSetup.hybrid) === Boolean(state.hybrid) &&
        (!state.hybrid || Number(lastSetup.crossesStringId) === Number(state.crossesStringId))
  ) ? lastSetup : null;
  const sameAsLast = Boolean(lastTension) && !stringerDecides &&
    Number(state.tensionLbs) === lastTension.tensionLbs && (state.tensionCrossesLbs ?? null) === (lastTension.tensionCrossesLbs ?? null);

  // One tension: − and + a pound at a time, or typed (40 to 70 lbs).
  const tensionStepper = (key, label) => {
    const value = state[key] ?? "";
    const problem = tensionTouched[key] ? tensionProblem(value) : null;
    const base = key === "tensionCrossesLbs" && (value === "" || value === null) ? state.tensionLbs : value;
    const bump = (delta) => update({ tensionMode: "lbs", [key]: stepTension(base, delta) });
    return (
      <div className="rb-stepper-field">
        <span className="rb-field__label" id={`rb-${key}-label`}>{label}</span>
        <div className="rb-stepper" role="group" aria-labelledby={`rb-${key}-label`}>
          <button type="button" className="rb-stepper__btn" aria-label={`${label}: 1 lb lower`} onClick={() => bump(-1)} disabled={parseFloat(base) <= 40}>
            <Minus size={18} />
          </button>
          <span className="rb-stepper__value">
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              aria-label={`${label} in pounds`}
              placeholder={key === "tensionCrossesLbs" ? String(state.tensionLbs ?? "") : String(middleLbs)}
              value={value}
              aria-invalid={Boolean(problem)}
              onChange={(event) => update({ tensionMode: "lbs", [key]: event.target.value })}
              onBlur={() => setTensionTouched((touched) => ({ ...touched, [key]: true }))}
            />
            <span aria-hidden="true">lbs</span>
          </span>
          <button type="button" className="rb-stepper__btn" aria-label={`${label}: 1 lb higher`} onClick={() => bump(1)} disabled={parseFloat(base) >= 70}>
            <Plus size={18} />
          </button>
        </div>
        {problem ? <span className="rb-field__error" role="alert">{problem}</span> : null}
      </div>
    );
  };

  const guide = tensionGuide(tensionCategory, state.ownString ? "" : string?.name);
  const note = tensionNote(state.tensionLbs, tensionCategory);
  const tensionStep = (
    <section>
      {heading("What tension?")}
      <div className="rb-guide">
        <p className="rb-guide__suggested">{guide.suggested}</p>
        <p>{guide.lower} {guide.higher}{guide.poly ? ` ${guide.poly}` : ""}</p>
        <p className="rb-guide__unsure">{guide.unsure}</p>
      </div>
      {stringerDecides ? null : (
        <>
          {showAdvanced ? (
            <div className="rb-split">
              {tensionStepper("tensionLbs", "Mains")}
              {tensionStepper("tensionCrossesLbs", "Crosses")}
            </div>
          ) : (
            tensionStepper("tensionLbs", "Tension")
          )}
          <p className="rb-stepper__note" aria-live="polite">
            {[sameAsLast ? "Same as last time" : null, note].filter(Boolean).join(" · ")}
            {parseTension(state.tensionLbs) !== middleLbs || (showAdvanced && state.tensionCrossesLbs) ? (
              <button
                type="button"
                className="rb-link"
                onClick={() => update({ tensionMode: "lbs", tensionLbs: middleLbs, tensionCrossesLbs: null })}
              >
                Back to {middleLbs} lbs
              </button>
            ) : null}
            {lastTension && !sameAsLast ? (
              <button
                type="button"
                className="rb-link"
                onClick={() => update({ tensionMode: "lbs", tensionLbs: lastTension.tensionLbs, tensionCrossesLbs: lastTension.tensionCrossesLbs ?? null })}
              >
                Use last time's {tensionLabel(lastTension)}
              </button>
            ) : null}
          </p>
          <button
            type="button"
            className="rb-link rb-advanced-toggle"
            aria-expanded={showAdvanced}
            onClick={() => {
              // Closing the split puts the crosses back to the mains.
              if (showAdvanced) update({ tensionCrossesLbs: null });
              setAdvancedOpen(!showAdvanced);
            }}
          >
            {showAdvanced ? "Same tension for mains and crosses" : "Different tension for mains and crosses"}
          </button>
        </>
      )}
      <label className={`rb-toggle rb-toggle--stringer${stringerDecides ? " is-on" : ""}`}>
        <input
          type="checkbox"
          role="switch"
          checked={stringerDecides}
          onChange={(event) => update(
            event.target.checked
              ? { tensionMode: "stringer", tensionCrossesLbs: null }
              : { tensionMode: "lbs", tensionLbs: parseTension(state.tensionLbs) ?? middleLbs },
          )}
        />
        <span className="rb-toggle__track" aria-hidden="true"><span /></span>
        <span className="rb-toggle__text">Let the stringer decide</span>
      </label>
    </section>
  );

  const reviewRow = (label, value, stepIndex) => (
    <div className="rb-review__row">
      <span className="rb-review__label">{label}</span>
      <span className="rb-review__value">{value}</span>
      {stepIndex !== undefined ? (
        <button type="button" className="rb-link" onClick={() => goTo(stepIndex)} aria-label={`Change ${label.toLowerCase()}`}>
          Change
        </button>
      ) : null}
    </div>
  );

  const reviewStep = (
    <section>
      {heading("Review and book")}
      <div className="rb-review">
        {reviewRow("Racket", state.racketName, 0)}
        {reviewRow(
          "String",
          state.ownString
            ? `Your own: ${clean(state.ownStringText)}`
            : string && chosenCrosses(state, catalog)
              ? `Mains: ${string.brand} ${string.name} ${state.gauge} · Crosses: ${chosenCrosses(state, catalog).brand} ${chosenCrosses(state, catalog).name} ${state.crossesGauge}`
              : string ? `${string.brand} ${string.name} · ${state.gauge}` : "",
          1,
        )}
        {reviewRow("Tension", state.tensionMode === "stringer" ? "Stringer's choice" : tensionLabel(state), 2)}
        {readyBy ? reviewRow("Ready", `${readyBy}, if you drop it off today`) : null}
      </div>
      {dropOff ? (
        <div className="rb-dropoff">
          <span className="rb-review__label">Drop-off and pickup</span>
          <p>{dropOff}</p>
        </div>
      ) : null}
      {balance ? (
        <div className="rb-wallet" role="group" aria-label="Points and store credit">
          <p className="rb-wallet__balance">
            <b>{balance.have}</b>
            {balance.after ? <span>{balance.after}</span> : null}
            {balance.next ? <span>{balance.next}</span> : null}
          </p>
          {totals.pointsOffer ? (
            <label className={`rb-toggle${state.usePoints ? " is-on" : ""}`}>
              <input
                type="checkbox"
                role="switch"
                checked={Boolean(state.usePoints)}
                onChange={(event) => update({ usePoints: event.target.checked })}
              />
              <span className="rb-toggle__track" aria-hidden="true"><span /></span>
              <span className="rb-toggle__text">
                Use {totals.pointsOffer.points} points · {bookingDollars(totals.pointsOffer.cents)} off
              </span>
            </label>
          ) : null}
          {totals.creditOffer ? (
            <label className={`rb-toggle${state.useCredit ? " is-on" : ""}`}>
              <input
                type="checkbox"
                role="switch"
                checked={Boolean(state.useCredit)}
                onChange={(event) => update({ useCredit: event.target.checked })}
              />
              <span className="rb-toggle__track" aria-hidden="true"><span /></span>
              <span className="rb-toggle__text">Use store credit · {bookingDollars(totals.creditOffer)} available</span>
            </label>
          ) : null}
        </div>
      ) : null}
      <dl className="rb-sum">
        <div><dt>Restring</dt><dd>{bookingDollars(totals.priceCents)}</dd></div>
        {totals.taxCents > 0 ? <div><dt>Sales tax</dt><dd>{bookingDollars(totals.taxCents)}</dd></div> : null}
        {totals.pointsCents > 0 ? <div><dt>Points</dt><dd>−{bookingDollars(totals.pointsCents)}</dd></div> : null}
        {totals.creditCents > 0 ? <div><dt>Store credit</dt><dd>−{bookingDollars(totals.creditCents)}</dd></div> : null}
      </dl>
      <div className="rb-total">
        <span>{totals.pointsCents || totals.creditCents ? "To pay" : "Total"}</span>
        <span>{bookingDollars(totals.dueCents)}</span>
      </div>
      {isAuthenticated ? null : (
        <p className="rb-note">You'll sign in to book. Points and store credit can be used at checkout.</p>
      )}
    </section>
  );

  const body = status === "missing"
    ? <p className="rb-note">We couldn't find this shop.</p>
    : !ready
      ? <p className="rb-note">Loading…</p>
      : { racket: racketStep, string: stringStep, tension: tensionStep, review: reviewStep }[stepKey];

  return (
    <div
      className="rb-screen"
      style={{ height: viewport ? `${viewport.height}px` : "100dvh", transform: viewport ? `translateY(${viewport.top}px)` : undefined }}
    >
      <div className="rb-frame">
        <header className="rb-header">
          <div className="rb-header__row">
            <button type="button" className="rb-close" aria-label="Close" onClick={close}>
              <X size={20} />
            </button>
            <div className="rb-header__titles">
              <h1 className="rb-title">Book a restring</h1>
              {vendor?.name ? <p className="rb-subtitle">{vendor.name}</p> : null}
            </div>
            <span className="rb-counter" aria-live="polite">{step + 1} of {BOOKING_STEPS.length}</span>
          </div>
          <div
            className="rb-progress"
            role="progressbar"
            aria-label={`Step ${step + 1} of ${BOOKING_STEPS.length}: ${BOOKING_STEPS[step].title}`}
            aria-valuemin={1}
            aria-valuemax={BOOKING_STEPS.length}
            aria-valuenow={step + 1}
          >
            <span style={{ width: `${((step + 1) / BOOKING_STEPS.length) * 100}%` }} />
          </div>
        </header>

        <main className="rb-body">
          {step > 0 && ready ? (
            <button type="button" className="rb-back" onClick={() => goTo(step - 1)}>Back</button>
          ) : null}
          {body}
        </main>

        {quizOpen ? <StringQuizSheet onClose={() => setQuizOpen(false)} onFinish={finishQuiz} /> : null}

        <footer className="rb-bar">
          <div className="rb-bar__summary">
            <span className="rb-bar__choices">{summary || "Choose your racket"}</span>
            {stepKey === "review" && priceCents !== null ? (
              <span className="rb-bar__price">{bookingDollars(totals.dueCents)} to pay</span>
            ) : priceCents !== null ? (
              <span className="rb-bar__price">{bookingDollars(priceCents)}{taxNote}</span>
            ) : null}
          </div>
          <button type="button" className="rb-bar__button" onClick={next} disabled={!canGoOn}>
            {savingRacket ? "Saving…" : stepKey === "review" ? "Book" : "Continue"}
          </button>
        </footer>
      </div>
    </div>
  );
}
