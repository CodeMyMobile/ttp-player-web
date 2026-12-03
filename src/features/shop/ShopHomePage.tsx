import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, MapPin, MessageCircle, Phone, RefreshCw, Store } from "lucide-react";

import MainLayout from "../../components/MainLayout";
import { getShopHome, type ShopHome } from "../../api/shop";
import { RacketPlaceholder } from "../../restringing/rackets/RacketPlaceholder.jsx";
import { shopProductPath } from "./shopPaths";
import ShopHeader, { useIsPhone } from "./ShopHeader";
import { pickupChip, racketCards, restringService, serviceLine } from "./shopHomeModel";
import "./ShopHomePage.css";

type Status = "loading" | "ready" | "error";

/**
 * The Tennis Plan shop's home (/shop, VITE_SHOP_V1; docs/ShopHome.dc.html). A shop that happens to
 * be local: the rackets (one card per racket, all weights), where you pick up, and a slim row into
 * restringing. Phase 1 sells from one shop, named as the seller at the bottom. Public: no sign-in
 * needed to browse. On phones its own header replaces the app's.
 */
export default function ShopHomePage() {
  const [home, setHome] = useState<ShopHome | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    getShopHome(controller.signal)
      .then((data) => {
        setHome(data);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if ((error as { name?: string })?.name === "AbortError") return;
        setStatus("error");
      });
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const seller = home?.seller || null;
  const rackets = useMemo(() => racketCards(home?.rackets), [home]);
  const restring = restringService(home?.services);
  const chip = seller ? pickupChip(seller) : "";
  const isPhone = useIsPhone();

  return (
    <MainLayout showDesktopNav={!isPhone} pageClassName="shop-chrome">
      <ShopHeader title="Shop" fallback="/" />
      <div className="sh-page">
        <header className="sh-head">
          <h1>Shop</h1>
          <p className="sh-sub">Rackets picked and strung by local stringers</p>
          {/* Later a store picker; for now it only says where and when. */}
          {chip ? <p className="sh-pickup"><MapPin size={14} aria-hidden="true" />{chip}</p> : null}
        </header>

        {status === "loading" ? <ShopHomeSkeleton /> : null}

        {status === "error" ? (
          <section className="sh-card sh-error" role="alert">
            <h2>Couldn't load the shop</h2>
            <p>Check your connection and try again.</p>
            <button type="button" className="sh-btn sh-btn--primary" onClick={retry}>
              <RefreshCw size={16} aria-hidden="true" /> Try again
            </button>
          </section>
        ) : null}

        {status === "ready" && seller ? (
          <>
            <section className="sh-rackets" aria-labelledby="sh-rackets-title">
              <div className="sh-section-head">
                <h2 id="sh-rackets-title">Rackets</h2>
              </div>

              {rackets.length ? (
                <div className="sh-grid">
                  {rackets.map((racket) => (
                    <Link
                      key={racket.slug}
                      className={`sh-racket${racket.outOfStock ? " is-out" : ""}`}
                      to={shopProductPath(racket.slug)}
                    >
                      <span className="sh-racket__img">
                        {/* alt="": the card's own text names the racket. */}
                        {racket.image ? (
                          <img
                            src={racket.image.src}
                            srcSet={racket.image.srcSet}
                            sizes={racket.image.sizes}
                            width={racket.image.width}
                            height={racket.image.height}
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        ) : <RacketPlaceholder size={80} />}
                        {racket.pickLabel ? <span className="sh-pick">{racket.pickLabel}</span> : null}
                      </span>
                      <span className="sh-racket__brand">{racket.brand}</span>
                      <b className="sh-racket__name">{racket.name}</b>
                      {racket.weightsLabel ? <span className="sh-racket__meta">{racket.weightsLabel}</span> : null}
                      <span className="sh-racket__foot">
                        <span className="sh-racket__price">{racket.priceLabel}</span>
                        {racket.outOfStock ? <span className="sh-out">Out of stock</span> : null}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="sh-card sh-empty">
                  <RacketPlaceholder size={64} />
                  <h3>No rackets listed right now</h3>
                  <p>Check back soon{seller.sms_href ? ", or text the shop to ask what's in." : "."}</p>
                </div>
              )}
            </section>

            {restring ? (
              <Link className="sh-restring" to={restring.path}>
                <span className="sh-restring__icon" aria-hidden="true"><RestringIcon /></span>
                <span className="sh-restring__text">
                  <b>Need a restring?</b>
                  {serviceLine(restring, seller) ? <span>{serviceLine(restring, seller)}</span> : null}
                </span>
                <span className="sh-restring__cta">Book <ChevronRight size={16} aria-hidden="true" /></span>
              </Link>
            ) : null}

            <section className="sh-card sh-seller" aria-labelledby="sh-seller-title">
              <span className="sh-seller__icon" aria-hidden="true"><Store size={20} /></span>
              <div className="sh-seller__text">
                <h2 id="sh-seller-title">Sold by {seller.name}</h2>
                {seller.address ? <p>{seller.address}</p> : null}
                <Link className="sh-link" to={seller.profile_path}>See the shop's page</Link>
              </div>
              {seller.sms_href || seller.phone_href ? (
                <a className="sh-btn sh-seller__ask" href={seller.sms_href || seller.phone_href || undefined}>
                  {seller.sms_href ? <MessageCircle size={16} aria-hidden="true" /> : <Phone size={16} aria-hidden="true" />}
                  Questions? {seller.sms_href ? "Text" : "Call"} the shop
                </a>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </MainLayout>
  );
}

function ShopHomeSkeleton() {
  return (
    <div className="sh-skeleton" aria-busy="true" aria-label="Loading the shop">
      <div className="sh-grid">
        {[0, 1, 2, 3].map((key) => <div key={key} className="sh-skel sh-skel--card" />)}
      </div>
    </div>
  );
}

/** A racket head with strings, for the restringing card. */
function RestringIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <ellipse cx="11" cy="9" rx="6.5" ry="7.5" />
      <path d="M7.5 5.5v7M11 3v12M14.5 5.5v7M5 9h12M6 12h10M6 6h10" strokeWidth="1" />
      <path d="M14.5 15.5 20 21" />
    </svg>
  );
}
