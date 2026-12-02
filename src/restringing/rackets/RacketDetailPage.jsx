import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ChevronLeft, Minus, Plus, Search, X } from "lucide-react";

import { useAuth } from "../../context/AuthContext.jsx";
import { isShopBookingV2Enabled, isShopRacketsEnabled } from "../../utils/featureFlags";
import RestringingPlayerFlow from "../RestringingPlayerFlow.jsx";
import { formatMoneyCents } from "../playerFlow.js";
import {
  getMyWallet,
  getVendorProfile,
  listMyOrders,
  listServiceTiers,
  listVendorRackets,
  listVendorStrings,
  listVendors,
} from "../restringingService.js";
import { findVendorBySlug } from "../vendorProfileRoutes.js";
import {
  bookableStrings,
  gaugesOf,
  parseTension,
  readyByLabel,
  searchStrings,
  startingTension,
  TENSION_LIMITS,
} from "../booking/bookingModel.js";
import {
  firstOpenGrip,
  gripOptions,
  groupRacketModels,
  lastShopSetup,
  purchasePoints,
  racketCheckoutItems,
  racketFullName,
  strungLabel,
  strungPriceCents,
  weightLabel,
} from "./racketShopModel.js";
import { RacketPlaceholder } from "./RacketPlaceholder.jsx";
import "./ShopRackets.css";

const clean = (value) => String(value ?? "").trim();

/**
 * A racket on the shop's page (/<shop>/rackets/<model>, VITE_SHOP_RACKETS; docs/Racket.dc.html):
 * its weights and grips (a grip the shop marked out is shown, not chosen), strung to the
 * player's last restring here (labor free, the string only) or unstrung, where and when to
 * collect it, the stringer's note, and a pinned "Buy and collect". Buying hands the racket
 * (and its string job) to the existing checkout, which takes card, points and credit.
 */
export default function RacketDetailPage() {
  const { vendorSlug: slug = "", modelKey = "" } = useParams();
  const { isAuthenticated, loading: authLoading } = useAuth();

  const [vendor, setVendor] = useState(null);
  const [status, setStatus] = useState("loading");
  const [rackets, setRackets] = useState(null);
  const [tiers, setTiers] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [orders, setOrders] = useState([]);
  const [wallet, setWallet] = useState(null);

  const [variantId, setVariantId] = useState(null);
  const [grip, setGrip] = useState(null);
  // "strung" or "unstrung"; null until we know whether there's a last restring to start from.
  const [stringMode, setStringMode] = useState(null);
  // The string job: last time's string and tension here, or one they pick.
  const [strung, setStrung] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [gripHelp, setGripHelp] = useState(false);
  const [checkout, setCheckout] = useState(false);

  // The shop, its rackets, services and strings.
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
        if (!profile) {
          setStatus("missing");
          return;
        }
        Promise.all([
          listVendorRackets(profile.id).catch(() => []),
          listVendorStrings({ vendorId: profile.id }).then((data) => (Array.isArray(data?.catalog) ? data.catalog : [])).catch(() => []),
        ]).then(([rows, strings]) => {
          if (cancelled) return;
          setRackets(rows);
          setCatalog(strings);
          setStatus("ready");
        });
      })
      .catch(() => { if (!cancelled) setStatus("missing"); });
    listServiceTiers()
      .then((rows) => { if (!cancelled) setTiers(Array.isArray(rows) ? rows : []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [slug]);

  // Their past orders here (for "from your last restring") and points, once signed in.
  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      setOrders([]);
      return undefined;
    }
    let cancelled = false;
    listMyOrders()
      .then((rows) => { if (!cancelled) setOrders(Array.isArray(rows) ? rows : []); })
      .catch(() => {});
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

  const model = useMemo(
    () => groupRacketModels(rackets).find((row) => row.key === modelKey) || null,
    [modelKey, rackets],
  );
  const variant = model ? model.variants.find((row) => row.id === variantId) || model.variants[0] : null;
  const lastSetup = useMemo(
    () => (vendor ? lastShopSetup(orders, { vendorId: vendor.id, tiers, catalog }) : null),
    [catalog, orders, tiers, vendor],
  );
  // Strings the shop has priced: with a racket the player pays for the string only.
  const strings = useMemo(
    () => bookableStrings(catalog, tiers).filter((row) => row.string_price_cents !== null && row.string_price_cents !== undefined),
    [catalog, tiers],
  );

  // A grip that's open on the weight shown; the first open one when theirs isn't.
  useEffect(() => {
    if (!variant) return;
    const open = gripOptions(variant).filter((option) => !option.out).map((option) => option.size);
    if (!open.includes(grip)) setGrip(firstOpenGrip(variant));
  }, [grip, variant]);

  // Strung by default, to their last restring here; unstrung when there isn't one to copy.
  useEffect(() => {
    if (stringMode !== null || status !== "ready" || authLoading) return;
    if (lastSetup && strungPriceCents(lastSetup, catalog) !== null) {
      setStrung(lastSetup);
      setStringMode("strung");
    } else {
      setStringMode("unstrung");
    }
  }, [authLoading, catalog, lastSetup, status, stringMode]);
  // Last time's setup arrives after sign-in: offer it if they haven't chosen yet.
  useEffect(() => {
    if (!strung && lastSetup && strungPriceCents(lastSetup, catalog) !== null) setStrung(lastSetup);
  }, [catalog, lastSetup, strung]);

  if (!isShopBookingV2Enabled() || !isShopRacketsEnabled()) return <Navigate to={`/${slug}`} replace />;

  if (status === "loading") {
    return <div className="sr-detail sr-detail--status"><p>Loading…</p></div>;
  }
  if (status === "missing" || !model || !variant) {
    return (
      <div className="sr-detail sr-detail--status">
        <p>{status === "missing" ? "We couldn't find this shop." : "This racket isn't for sale here any more."}</p>
        <Link to={`/${slug}`}>Back to the shop</Link>
      </div>
    );
  }

  const stringCents = stringMode === "strung" && strung ? strungPriceCents(strung, catalog) : null;
  const isStrung = stringMode === "strung" && strung && stringCents !== null;
  const subtotalCents = Number(variant.price_cents) + (isStrung ? stringCents : 0);
  const taxCents = Math.round(subtotalCents * (Number(vendor.tax_rate) || 0));
  const points = purchasePoints(variant, isStrung ? stringCents : 0);
  const redeemable = Number(wallet?.redeemable_cents) || 0;
  const readyBy = isStrung ? readyByLabel(vendor.turnaround_days) : null;
  const grips = gripOptions(variant);
  const name = racketFullName(variant);
  const strungTension = isStrung ? parseTension(strung.tensionLbs) : null;
  const strungGauges = isStrung ? gaugesOf(catalog.find((row) => Number(row.id) === Number(strung.stringId))) : [];

  const chooseString = (row) => {
    const gauges = gaugesOf(row);
    setStrung({
      ownString: false,
      hybrid: false,
      stringId: row.id,
      gauge: gauges[0] || "",
      ...startingTension(row, {}, lastSetup),
    });
    setStringMode("strung");
    setPickerOpen(false);
    setQuery("");
  };
  const stepTension = (delta) => {
    const current = parseTension(strung?.tensionLbs) ?? 52;
    const next = Math.min(TENSION_LIMITS.maxLbs, Math.max(TENSION_LIMITS.minLbs, current + delta));
    setStrung((setup) => ({ ...setup, tensionMode: "lbs", tensionLbs: next, tensionCrossesLbs: null }));
  };

  if (checkout && grip) {
    const items = racketCheckoutItems({ racket: variant, grip, strung: isStrung ? strung : null, tiers, catalog });
    const job = items.find((item) => item.item_type === "restring") || null;
    return (
      <RestringingPlayerFlow
        vendorSlug={slug}
        checkoutHandoff={{
          vendor,
          tierId: job ? job.service_tier_id : null,
          item: job,
          items,
          summary: [`Grip ${grip}`, isStrung ? `strung ${strungLabel(strung, catalog)}` : "unstrung"].join(" · "),
          purchase: {
            title: name,
            imageUrl: variant.image_url || null,
            racketCents: Number(variant.price_cents),
            stringCents: isStrung ? stringCents : 0,
            stringLabel: isStrung ? strungLabel(strung, catalog) : null,
            subtotalCents,
            taxCents,
            strung: Boolean(isStrung),
          },
          onBack: () => setCheckout(false),
        }}
      />
    );
  }

  const results = query ? searchStrings(strings, query) : strings;

  return (
    <div className="sr-detail">
      <header className="sr-detail__top">
        <Link to={`/${slug}`} className="sr-back" aria-label={`Back to ${vendor.name}`}><ChevronLeft size={22} /></Link>
        <span>{vendor.name}</span>
      </header>

      <div className="sr-photo">
        {variant.image_url ? <img src={variant.image_url} alt={name} /> : <RacketPlaceholder size={200} />}
      </div>

      <main className="sr-detail__body">
        <div className="sr-title">
          <span className="sr-title__brand">{model.brand}</span>
          <h1>{model.name}</h1>
          {model.specLine ? <span className="sr-title__spec">{model.specLine}</span> : null}
        </div>

        {model.variants.length > 1 ? (
          <fieldset className="sr-field">
            <legend>Weight</legend>
            <div className="sr-options">
              {model.variants.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  className={`sr-option${row.id === variant.id ? " is-selected" : ""}`}
                  aria-pressed={row.id === variant.id}
                  onClick={() => setVariantId(row.id)}
                >
                  {weightLabel(row)}
                  {row.price_cents !== variant.price_cents ? <small>{formatMoneyCents(row.price_cents)}</small> : null}
                </button>
              ))}
            </div>
          </fieldset>
        ) : null}

        <fieldset className="sr-field">
          <legend>Grip size</legend>
          <div className="sr-options sr-options--wrap">
            {grips.map((option) => (
              <button
                key={option.size}
                type="button"
                className={`sr-option${option.out ? " is-out" : ""}${option.size === grip ? " is-selected" : ""}`}
                aria-pressed={option.size === grip}
                disabled={option.out}
                onClick={() => setGrip(option.size)}
              >
                {option.size}{option.out ? " · out" : ""}
              </button>
            ))}
          </div>
          {!grip ? <p className="sr-note">Every grip of this weight is out right now. Text the shop to order one.</p> : null}
          <button type="button" className="sr-link" aria-expanded={gripHelp} onClick={() => setGripHelp((open) => !open)}>
            Not sure of your grip size?
          </button>
          {gripHelp ? (
            <p className="sr-note">
              Measure from the middle crease of your palm to the tip of your ring finger: that length in inches is your grip. Most adults use 4 1/4 or 4 3/8. Between two sizes, pick the smaller; an overgrip adds about 1/16. Or ask us when you collect.
            </p>
          ) : null}
        </fieldset>

        <fieldset className="sr-field">
          <legend>Strings</legend>
          <button
            type="button"
            className={`sr-string${stringMode === "strung" && strung ? " is-selected" : ""}`}
            aria-pressed={stringMode === "strung" && Boolean(strung)}
            onClick={() => (strung ? setStringMode("strung") : setPickerOpen(true))}
          >
            <span className="sr-string__text">
              <b>{strung ? "Strung to your spec" : "Strung"}</b>
              <span>
                {strung
                  ? `${strungLabel(strung, catalog)}${strung === lastSetup ? " · from your last restring" : ""}`
                  : "Choose a string; stringing is free with a racket"}
              </span>
            </span>
            {strung && strungPriceCents(strung, catalog) !== null ? <span className="sr-string__price">+{formatMoneyCents(strungPriceCents(strung, catalog))}</span> : null}
          </button>
          {strungGauges.length > 1 ? (
            <div className="sr-gauges" role="group" aria-label="Gauge">
              <span>Gauge</span>
              {strungGauges.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`sr-chip${clean(strung.gauge) === value ? " is-selected" : ""}`}
                  aria-pressed={clean(strung.gauge) === value}
                  onClick={() => setStrung((setup) => ({ ...setup, gauge: value }))}
                >
                  {value}
                </button>
              ))}
            </div>
          ) : null}
          {isStrung && strung.tensionMode !== "stringer" && strungTension !== null ? (
            <div className="sr-tension" role="group" aria-label="Tension">
              <span>Tension</span>
              <button type="button" aria-label="2 lbs looser" onClick={() => stepTension(-2)} disabled={strungTension <= TENSION_LIMITS.minLbs}><Minus size={16} /></button>
              <b aria-live="polite">{strungTension} lbs</b>
              <button type="button" aria-label="2 lbs tighter" onClick={() => stepTension(2)} disabled={strungTension >= TENSION_LIMITS.maxLbs}><Plus size={16} /></button>
            </div>
          ) : null}
          <button
            type="button"
            className={`sr-string${stringMode === "unstrung" ? " is-selected" : ""}`}
            aria-pressed={stringMode === "unstrung"}
            onClick={() => setStringMode("unstrung")}
          >
            <span className="sr-string__text"><b>Unstrung</b></span>
            <span className="sr-string__price sr-string__price--muted">+$0</span>
          </button>
          <button type="button" className="sr-link" onClick={() => setPickerOpen(true)}>
            {strung ? "Choose a different string" : "Choose a string"}
          </button>
        </fieldset>

        <div className="sr-collect">
          <b>Collect at {vendor.name}{readyBy ? ` · ready ${readyBy}` : ""}</b>
          <span>
            Pay now in the app{readyBy ? "" : "; we text you when it's ready"}.
            {points > 0 ? ` Earn ${points} points` : ""}
            {points > 0 && redeemable > 0 ? `, or use ${formatMoneyCents(redeemable)} off.` : points > 0 ? "." : ""}
            {points <= 0 && redeemable > 0 ? ` Use ${formatMoneyCents(redeemable)} off with your points.` : ""}
          </span>
        </div>

        {clean(variant.description) ? (
          <div className="sr-note-block">
            <b>From our stringers</b>
            <p>{clean(variant.description)}</p>
          </div>
        ) : null}
      </main>

      <div className="sr-buybar">
        <span className="sr-buybar__price">
          <b>{formatMoneyCents(variant.price_cents)}</b>
          <small>{isStrung ? `+ ${formatMoneyCents(stringCents)} strings · tax at checkout` : "tax at checkout"}</small>
        </span>
        <button type="button" className="sr-buybar__button" disabled={!grip} onClick={() => setCheckout(true)}>
          Buy and collect
        </button>
      </div>

      {pickerOpen ? (
        <div className="sr-sheet" role="dialog" aria-modal="true" aria-labelledby="sr-sheet-title">
          <div className="sr-sheet__panel">
            <div className="sr-sheet__head">
              <h2 id="sr-sheet-title">Choose a string</h2>
              <button type="button" aria-label="Close" onClick={() => setPickerOpen(false)}><X size={20} /></button>
            </div>
            <p className="sr-note">Stringing is free with a new racket: you pay for the string.</p>
            <label className="sr-search">
              <Search size={16} aria-hidden="true" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search strings" aria-label="Search strings" />
            </label>
            <ul className="sr-sheet__list">
              {results.slice(0, 40).map((row) => (
                <li key={row.id}>
                  <button type="button" onClick={() => chooseString(row)}>
                    <span><b>{clean(`${row.brand || ""} ${row.name || ""}`)}</b><small>{gaugesOf(row).join(", ")}</small></span>
                    <span>{row.string_price_cents != null ? `+${formatMoneyCents(row.string_price_cents)}` : ""}</span>
                  </button>
                </li>
              ))}
              {!results.length ? <li className="sr-note">No strings match.</li> : null}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
