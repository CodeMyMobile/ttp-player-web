import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, Clock, MapPin, MessageCircle, Phone, RefreshCw, Store, XCircle } from "lucide-react";

import MainLayout from "../../components/MainLayout";
import { getShopProduct, type ShopProduct } from "../../api/shop";
import { RacketPlaceholder } from "../../restringing/rackets/RacketPlaceholder.jsx";
import { SHOP_HOME_PATH } from "./shopPaths";
import ShopCheckoutDrawer from "./ShopCheckoutDrawer";
import ShopProductGallery from "./ShopProductGallery";
import ShopHeader, { useIsPhone, useScrolledPast } from "./ShopHeader";
import { parseDrawerState, resolveChoice, stringOptions, unstrungAvailable, writeDrawerState, type StringChoice } from "./shopCheckoutModel";
import { formatShopPrice } from "./shopHomeModel";
import {
  buyBarLine,
  buyButton,
  distanceLabel,
  effectiveChoice,
  findGrip,
  findWeight,
  galleryImages,
  gripNote,
  isNotFound,
  parseSelection,
  pickupPlaceLine,
  pointsLabel,
  readyLabel,
  resolveSelection,
  serializeSelection,
  specRows,
  stockLine,
  storedPlayerLocation,
  stringingPerk,
  toLatLng,
  todayHoursLine,
  weightLabel,
  type ShopSelection,
} from "./shopProductModel";
import "./ShopHomePage.css";
import "./ShopProductPage.css";

type Status = "loading" | "ready" | "missing" | "error";

/**
 * One racket in the Tennis Plan shop (/shop/p/:slug, VITE_SHOP_V1; docs/Racket.dc.html,
 * docs/Product.dc.html). Choose a weight and a grip; the choice is kept in the link (?w=&g=) so
 * it can be shared. Phase 1: sold by one shop, named as the seller; the only social proof is
 * Stringer's pick; stringing labor is free and the string is chosen at checkout.
 */
export default function ShopProductPage() {
  const { slug = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<ShopProduct | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    getShopProduct(slug, controller.signal)
      .then((product) => {
        setData(product);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if ((error as { name?: string })?.name === "AbortError") return;
        setStatus(isNotFound(error) ? "missing" : "error");
      });
    return () => controller.abort();
  }, [slug, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  const selection = useMemo(
    () => resolveSelection(data?.weights, parseSelection(searchParams)),
    [data, searchParams],
  );
  const choose = useCallback(
    (next: ShopSelection) => setSearchParams(serializeSelection(next), { replace: true }),
    [setSearchParams],
  );

  const weight = findWeight(data?.weights, selection.weightId);
  const gripRow = findGrip(weight, selection.grip);
  const buy = buyButton(data, selection);
  // The checkout drawer (W4): open, and the string chosen in it, are kept in the link too
  // (?buy=1&s=&ga=&t=, or s=unstrung), so a reload or a sign-in that leaves the page comes back to it.
  const drawer = useMemo(() => parseDrawerState(searchParams), [searchParams]);
  // The player's choice (or the link's); with none, the weight's preselect (ttp-api #536): its
  // string, or Unstrung when the API says null. A choice already made is never replaced.
  const stringChoice = useMemo(() => {
    const options = stringOptions(data?.stringing);
    const canBuyUnstrung = unstrungAvailable(data?.stringing);
    return effectiveChoice(resolveChoice(options, drawer.choice, canBuyUnstrung), weight, options, canBuyUnstrung);
  }, [data, drawer.choice, weight]);
  // When it's ready, as the API words it, for the choice the drawer would open on.
  const ready = data ? readyLabel(data.product, gripRow, !stringChoice.unstrung) : null;
  const isPhone = useIsPhone();
  const [titleEl, setTitleEl] = useState<HTMLElement | null>(null);
  const titleShown = useScrolledPast(titleEl);
  const racketName = data ? `${data.product.brand} ${data.product.name}`.trim() : "";
  const setDrawer = useCallback(
    (open: boolean, choice: StringChoice) =>
      setSearchParams((current) => writeDrawerState(current, { open, choice }), { replace: true }),
    [setSearchParams],
  );
  const onBuy = useCallback(() => setDrawer(true, stringChoice), [setDrawer, stringChoice]);
  const closeDrawer = useCallback(() => setDrawer(false, stringChoice), [setDrawer, stringChoice]);
  const onChoice = useCallback((next: StringChoice) => setDrawer(true, next), [setDrawer]);
  const drawerOpen = drawer.open && status === "ready" && Boolean(data) && Boolean(weight) && buy.enabled && Boolean(selection.grip);

  return (
    <MainLayout showDesktopNav={!isPhone} pageClassName="shop-chrome">
      <ShopHeader title={racketName} showTitle={Boolean(racketName) && titleShown} fallback={SHOP_HOME_PATH} />
      <div className="sh-page sp-page">

        {status === "loading" ? <div className="sh-skel sp-skel" aria-busy="true" aria-label="Loading the racket" /> : null}

        {status === "missing" ? (
          <section className="sh-card sh-empty" role="status">
            <RacketPlaceholder size={64} />
            <h3>This racket isn't available</h3>
            <p>It may have sold out or been taken off the shop.</p>
            <Link className="sh-btn sh-btn--primary" to={SHOP_HOME_PATH}>See all rackets</Link>
          </section>
        ) : null}

        {status === "error" ? (
          <section className="sh-card sh-error" role="alert">
            <h2>Couldn't load this racket</h2>
            <p>Check your connection and try again.</p>
            <button type="button" className="sh-btn sh-btn--primary" onClick={retry}>
              <RefreshCw size={16} aria-hidden="true" /> Try again
            </button>
          </section>
        ) : null}

        {status === "ready" && data ? (
          <ProductBody data={data} selection={selection} choose={choose} ready={ready} titleRef={setTitleEl} />
        ) : null}
      </div>

      {status === "ready" && data ? (
        <div className="sp-buybar">
          <div className="sp-buybar__inner">
            <div className="sp-buybar__text">
              <span>{buy.hint || buyBarLine(ready, data.seller.neighborhood)}</span>
            </div>
            <button type="button" className="sh-btn sh-btn--primary sp-buy" disabled={!buy.enabled} onClick={onBuy}>
              {buy.label}
            </button>
          </div>
        </div>
      ) : null}
      {drawerOpen && data && weight && selection.grip ? (
        <ShopCheckoutDrawer
          data={data}
          weight={weight}
          grip={selection.grip}
          choice={stringChoice}
          onChoice={onChoice}
          onClose={closeDrawer}
        />
      ) : null}
    </MainLayout>
  );
}

function ProductBody({
  data,
  selection,
  choose,
  ready,
  titleRef,
}: {
  data: ShopProduct;
  selection: ShopSelection;
  choose: (next: ShopSelection) => void;
  /** The API's ready label for the choice the drawer opens on. */
  ready: string | null;
  titleRef: (element: HTMLElement | null) => void;
}) {
  const { product, seller, weights } = data;
  const weight = findWeight(weights, selection.weightId);
  // The racket's photos stay put when the weight changes (they belong to the racket, not the weight).
  const images = useMemo(() => galleryImages(data, weight), [data, weight]);
  const stock = stockLine(findGrip(weight, selection.grip));
  // The player's stored location (match play's), read once; no location → no distance.
  const distance = useMemo(() => {
    let storage: Storage | null = null;
    try { storage = window.localStorage; } catch { storage = null; }
    return distanceLabel(storedPlayerLocation(storage), toLatLng(seller));
  }, [seller]);
  const todayHours = todayHoursLine(seller);
  const pickedBy = weight ? weight.picked_by : product.picked_by;
  const points = pointsLabel(weight?.points_to_earn, seller);
  const specs = specRows(product.specs, weight);
  const ask = seller.sms_href || seller.phone_href;
  const perk = stringingPerk(data.stringing);

  return (
    <div className="sp-layout">
      <div className="sp-media">
        <ShopProductGallery
          images={images}
          name={`${product.brand} ${product.name}`.trim()}
          badge={pickedBy ? <span className="sh-pick">Picked by {pickedBy}</span> : null}
        />
      </div>

      <div className="sp-info">
        <header className="sp-head">
          <p className="sh-racket__brand">{product.brand}</p>
          <h1 ref={titleRef}>{product.name}</h1>
          <p className="sp-price">
            {weight ? formatShopPrice(weight.price_cents) : `from ${formatShopPrice(product.from_price_cents)}`}
          </p>
          {points ? <p className="sp-points">{points}</p> : null}
        </header>

        <section className="sh-card sp-pickup" aria-labelledby="sp-pickup-title" aria-live="polite">
          <h2 id="sp-pickup-title">Available for pickup</h2>
          <p className="sp-pickup__place"><MapPin size={16} aria-hidden="true" />{pickupPlaceLine(seller, distance)}</p>
          {stock ? (
            <p className={`sp-pickup__row is-${stock.tone}`}>
              {stock.tone === "ok" ? <CheckCircle2 size={16} aria-hidden="true" /> : stock.tone === "low" ? <AlertCircle size={16} aria-hidden="true" /> : <XCircle size={16} aria-hidden="true" />}
              {stock.text}
            </p>
          ) : null}
          {ready ? <p className="sp-pickup__row"><Clock size={16} aria-hidden="true" />{ready}</p> : null}
          {todayHours ? <p className="sp-pickup__hours">{todayHours}</p> : null}
        </section>

        <ul className="sp-perks">
          <li><b>{perk.title}</b><span>{perk.detail}</span></li>
        </ul>

        {product.description ? <p className="sp-desc">{product.description}</p> : null}

        <section className="sp-choose" aria-labelledby="sp-weight-title">
          <h2 id="sp-weight-title">Weight</h2>
          <div className="sp-chips">
            {weights.map((item) => {
              const chosen = item.racket_product_id === selection.weightId;
              return (
                <button
                  key={item.racket_product_id}
                  type="button"
                  className={`sp-chip${chosen ? " is-on" : ""}`}
                  aria-pressed={chosen}
                  disabled={!item.in_stock}
                  onClick={() => choose({ weightId: item.racket_product_id, grip: null })}
                >
                  <span>{weightLabel(item)}</span>
                  {item.in_stock ? (
                    weights.some((other) => other.price_cents !== item.price_cents) ? <small>{formatShopPrice(item.price_cents)}</small> : null
                  ) : <small>Out of stock</small>}
                </button>
              );
            })}
          </div>
        </section>

        {weight ? (
          <section className="sp-choose" aria-labelledby="sp-grip-title">
            <h2 id="sp-grip-title">Grip size</h2>
            <div className="sp-chips">
              {weight.grips.map((grip) => {
                const chosen = grip.grip_size === selection.grip;
                const note = gripNote(grip);
                return (
                  <button
                    key={grip.grip_size}
                    type="button"
                    className={`sp-chip${chosen ? " is-on" : ""}${grip.low_stock ? " is-low" : ""}`}
                    aria-pressed={chosen}
                    disabled={!grip.in_stock}
                    onClick={() => choose({ weightId: weight.racket_product_id, grip: grip.grip_size })}
                  >
                    <span>{grip.grip_size}</span>
                    {note ? <small>{note}</small> : null}
                  </button>
                );
              })}
            </div>
            {ask ? (
              <p className="sp-help">
                Not sure of your grip size? <a href={ask}>{seller.sms_href ? "Text" : "Call"} the shop</a>
              </p>
            ) : null}
          </section>
        ) : (
          <p className="sp-help">Every weight is out of stock right now.</p>
        )}

        {weight?.stringer_note ? (
          <section className="sh-card sp-note" aria-labelledby="sp-note-title">
            <h2 id="sp-note-title">From our stringers</h2>
            <p>{weight.stringer_note}</p>
            {weight.picked_by ? <span className="sp-note__by">— {weight.picked_by}, {seller.name}</span> : null}
          </section>
        ) : null}

        {specs.length ? (
          <section className="sp-specs" aria-labelledby="sp-specs-title">
            <h2 id="sp-specs-title">Specs</h2>
            <dl>
              {specs.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ) : null}

        <section className="sh-card sh-seller" aria-labelledby="sp-seller-title">
          <span className="sh-seller__icon" aria-hidden="true"><Store size={20} /></span>
          <div className="sh-seller__text">
            <h2 id="sp-seller-title">Sold by {seller.name}</h2>
            {seller.address ? <p>{seller.address}</p> : null}
            {seller.exchange_policy ? <p className="sp-policy">{seller.exchange_policy}</p> : null}
            <Link className="sh-link" to={seller.profile_path}>See the shop's page</Link>
          </div>
          {ask ? (
            <a className="sh-btn sh-seller__ask" href={ask}>
              {seller.sms_href ? <MessageCircle size={16} aria-hidden="true" /> : <Phone size={16} aria-hidden="true" />}
              Questions? {seller.sms_href ? "Text" : "Call"} the shop
            </a>
          ) : null}
        </section>
      </div>
    </div>
  );
}
