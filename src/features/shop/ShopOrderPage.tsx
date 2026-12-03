import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Clock, MessageCircle, Phone, RefreshCw, Sparkles, Store, XCircle } from "lucide-react";

import MainLayout from "../../components/MainLayout";
import { getShopHome, type ShopSeller } from "../../api/shop";
import { getMyOrder } from "../../restringing/restringingService.js";
import { RacketPlaceholder } from "../../restringing/rackets/RacketPlaceholder.jsx";
import { SHOP_HOME_PATH, SHOP_ORDERS_PATH } from "./shopPaths";
import { sellerLine } from "./shopHomeModel";
import {
  boughtLines,
  keepChecking,
  orderFromDetail,
  orderView,
  pointsLine,
  racketsLine,
  receiptRows,
  redirectStatusFrom,
  shopContact,
  statusEstimate,
  statusText,
  type OrderView,
  type ShopOrder,
  type ShopOrderDetail,
  type ShopOrderVendor,
} from "./shopOrderModel";
import "./ShopHomePage.css";
import "./ShopOrderPage.css";

type Status = "loading" | "ready" | "missing" | "error";

// Right after paying, the shop's records can lag the card payment by a few seconds (the bank's
// check, Stripe's webhook). The page re-checks this many times, this far apart, then says so calmly.
const CHECKS = 6;
const CHECK_EVERY_MS = 3000;

/**
 * A paid racket order (/shop/orders/:id, VITE_SHOP_V1; signed in). Where the checkout drawer
 * (W4) lands, and where a bank's card check sends the player back to. GET /orders/:id (ttp-api
 * #530) reconciles a card payment with Stripe, as the list does, and carries the string names, the
 * shop and the points the order earns. Amounts are the order's own; the estimate is the shop's turnaround.
 */
export default function ShopOrderPage() {
  const { id } = useParams();
  const [order, setOrder] = useState<ShopOrder | null>(null);
  const [vendor, setVendor] = useState<ShopOrderVendor | null>(null);
  const [pointsToEarn, setPointsToEarn] = useState<number | null>(null);
  // The order's ready_estimate (ttp-api #536); undefined when an older API doesn't send it.
  const [readyEstimate, setReadyEstimate] = useState<ShopOrderDetail["ready_estimate"]>(undefined);
  const [seller, setSeller] = useState<ShopSeller | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [checksLeft, setChecksLeft] = useState(CHECKS);
  const [attempt, setAttempt] = useState(0);
  // Stripe adds redirect_status to the real query string (before the #) after a bank check.
  const redirectStatus = useMemo(() => redirectStatusFrom(window.location.search), []);

  useEffect(() => {
    let live = true;
    if (!id) {
      setStatus("missing");
      return undefined;
    }
    getMyOrder(id)
      .then((detail: ShopOrderDetail) => {
        if (!live) return;
        const found = orderFromDetail(detail);
        setOrder(found);
        setVendor(detail?.vendor || null);
        setPointsToEarn(detail?.points_to_earn ?? null);
        setReadyEstimate(detail && Object.prototype.hasOwnProperty.call(detail, "ready_estimate") ? detail.ready_estimate ?? null : undefined);
        setStatus(found ? "ready" : "missing");
      })
      .catch((error: unknown) => {
        if (!live) return;
        const code = (error as { status?: number })?.status;
        setStatus(code === 404 || code === 403 || code === 400 ? "missing" : "error");
      });
    return () => {
      live = false;
    };
  }, [id, attempt]);

  // The seller block and the text link come from the shop's public details.
  useEffect(() => {
    const controller = new AbortController();
    getShopHome(controller.signal)
      .then((home) => setSeller(home?.seller || null))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const view: OrderView | null = order ? orderView(order, { redirectStatus, checksLeft }) : null;

  // Still unpaid right after paying: look again in a moment, a few times.
  useEffect(() => {
    if (!view || !keepChecking(view)) return undefined;
    const timer = window.setTimeout(() => {
      setChecksLeft((left) => left - 1);
      setAttempt((value) => value + 1);
    }, CHECK_EVERY_MS);
    return () => window.clearTimeout(timer);
  }, [view, attempt]);

  const retry = useCallback(() => {
    setStatus("loading");
    setChecksLeft(CHECKS);
    setAttempt((value) => value + 1);
  }, []);

  return (
    <MainLayout>
      <div className="sh-page so-page">
        {status === "loading" ? <div className="sh-skel so-skel" aria-busy="true" aria-label="Loading your order" /> : null}

        {status === "missing" ? <OrderMissing /> : null}

        {status === "error" ? (
          <section className="sh-card sh-error" role="alert">
            <h2>Couldn't load your order</h2>
            <p>Check your connection and try again.</p>
            <button type="button" className="sh-btn sh-btn--primary" onClick={retry}>
              <RefreshCw size={16} aria-hidden="true" /> Try again
            </button>
          </section>
        ) : null}

        {status === "ready" && order && view ? (
          <OrderBody order={order} vendor={vendor} pointsToEarn={pointsToEarn} readyEstimate={readyEstimate} view={view} seller={seller} onRetry={retry} />
        ) : null}
      </div>
    </MainLayout>
  );
}

export function OrderMissing() {
  return (
    <section className="sh-card sh-empty" role="status">
      <RacketPlaceholder size={64} />
      <h3>We couldn't find that order</h3>
      <p>It may be on another account. Your orders are all in one place.</p>
      <Link className="sh-btn sh-btn--primary" to={SHOP_ORDERS_PATH}>See your orders</Link>
    </section>
  );
}

export function OrderBody({
  order,
  vendor = null,
  pointsToEarn = null,
  readyEstimate,
  view,
  seller,
  onRetry,
}: {
  order: ShopOrder;
  vendor?: ShopOrderVendor | null;
  pointsToEarn?: number | null;
  /** The order's ready_estimate from the API; undefined when it wasn't sent (an older API). */
  readyEstimate?: ShopOrderDetail["ready_estimate"];
  view: OrderView;
  seller: ShopSeller | null;
  onRetry: () => void;
}) {
  // The public seller details only when they're this order's shop.
  const shop = seller && Number(seller.id) === Number(order.vendor_id) ? seller : null;
  const shopName = order.vendor_name || vendor?.name || shop?.name || "the shop";
  const address = order.vendor_address || vendor?.address || shop?.address || null;
  const estimate = statusEstimate(readyEstimate, order, shop?.ready_estimate);
  const text = statusText(view, estimate, shopName);
  const lines = boughtLines(order.items);
  const receipt = receiptRows(order, view);
  const contact = shopContact(vendor?.public_phone, shop);
  const points = pointsLine(pointsToEarn, shopName, view);
  const rackets = racketsLine(order, view);
  const good = view === "paid" || view === "ready" || view === "collected";
  const waiting = view === "processing" || view === "slow";

  return (
    <>
      <section className={`sh-card so-status so-status--${good ? "good" : waiting ? "wait" : "bad"}`} aria-live="polite">
        <span className="so-status__icon" aria-hidden="true">
          {good ? <CheckCircle2 size={28} /> : waiting ? <Clock size={28} /> : <XCircle size={28} />}
        </span>
        <div>
          <p className="sh-eyebrow">Order #{order.id}</p>
          <h1>{text.title}</h1>
          {text.detail ? <p className="so-status__detail">{text.detail}</p> : null}
          {view === "slow" ? (
            <button type="button" className="sh-link so-linkbtn" onClick={onRetry}>Check again</button>
          ) : null}
        </div>
      </section>

      {points || rackets ? (
        <section className="sh-card so-notes" aria-label="When you collect it">
          {points ? (
            <p className="so-note so-note--points">
              <Sparkles size={18} aria-hidden="true" />
              <span>{points}</span>
            </p>
          ) : null}
          {rackets ? (
            <p className="so-note">
              <CheckCircle2 size={18} aria-hidden="true" />
              <span>{rackets}</span>
            </p>
          ) : null}
        </section>
      ) : null}

      {lines.length ? (
        <section className="sh-card so-section" aria-labelledby="so-bought">
          <h2 id="so-bought">What you bought</h2>
          <ul className="so-bought">
            {lines.map((line) => (
              <li key={line.key}>
                <span className="so-bought__img" aria-hidden="true">
                  {line.imageUrl ? <img src={line.imageUrl} alt="" /> : <RacketPlaceholder size={36} />}
                </span>
                <span>
                  <b>{line.title}</b>
                  {line.detail ? <span className="so-bought__detail">{line.detail}</span> : null}
                  {line.laborFree ? <span className="so-bought__free">Free stringing labor</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="sh-card so-section" aria-labelledby="so-receipt">
        <h2 id="so-receipt">Receipt</h2>
        <dl className="so-receipt">
          {receipt.map((row) => (
            <div key={row.label} className={row.kind ? `is-${row.kind}` : undefined}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="sh-card sh-seller" aria-labelledby="so-collect">
        <span className="sh-seller__icon" aria-hidden="true"><Store size={20} /></span>
        <div className="sh-seller__text">
          <h2 id="so-collect">Collect at {shopName}</h2>
          {address ? <p>{address}</p> : null}
          {shop && sellerLine(shop) ? <p>{sellerLine(shop)}</p> : null}
          {shop ? <Link className="sh-link" to={shop.profile_path}>See the shop's page</Link> : null}
        </div>
        {contact ? (
          <a className="sh-btn sh-seller__ask" href={contact.href}>
            {contact.kind === "text" ? <MessageCircle size={16} aria-hidden="true" /> : <Phone size={16} aria-hidden="true" />}
            Questions? {contact.kind === "text" ? "Text" : "Call"} the shop
          </a>
        ) : null}
      </section>

      <nav className="so-links" aria-label="Next">
        <Link className="sh-btn sh-btn--primary" to={SHOP_ORDERS_PATH}>See your orders</Link>
        <Link className="sh-btn" to={SHOP_HOME_PATH}>Back to the shop</Link>
      </nav>
    </>
  );
}
