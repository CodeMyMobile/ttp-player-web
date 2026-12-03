import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, RefreshCw } from "lucide-react";

import MainLayout from "../../components/MainLayout";
import { listMyOrders } from "../../restringing/restringingService.js";
import { RacketPlaceholder } from "../../restringing/rackets/RacketPlaceholder.jsx";
import { SHOP_HOME_PATH, shopOrderPath } from "./shopPaths";
import { groupShopOrders, orderRow, type OrderGroups } from "./shopOrdersModel";
import type { ShopOrder } from "./shopOrderModel";
import "./ShopHomePage.css";
import "./ShopOrdersPage.css";

type Status = "loading" | "ready" | "error";

/**
 * The player's shop orders (/shop/orders, VITE_SHOP_V1; signed in): orders with a racket on
 * them, Current then Past. Restring-only orders have their own screens. Each row opens the
 * order (/shop/orders/:id).
 */
export default function ShopOrdersPage() {
  const [groups, setGroups] = useState<OrderGroups | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    listMyOrders()
      .then((orders: ShopOrder[]) => {
        if (!live) return;
        setGroups(groupShopOrders(orders));
        setStatus("ready");
      })
      .catch(() => {
        if (live) setStatus("error");
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((value) => value + 1);
  }, []);

  return (
    <MainLayout>
      <div className="sh-page sos-page">
        <header className="sh-head">
          <p className="sh-eyebrow">Shop</p>
          <h1>Your orders</h1>
        </header>
        <ShopOrdersBody status={status} groups={groups} onRetry={retry} />
      </div>
    </MainLayout>
  );
}

export function ShopOrdersBody({
  status,
  groups,
  onRetry,
}: {
  status: Status;
  groups: OrderGroups | null;
  onRetry: () => void;
}) {
  if (status === "loading") {
    return (
      <div className="sh-skeleton" aria-busy="true" aria-label="Loading your orders">
        {[0, 1, 2].map((key) => <div key={key} className="sh-skel sos-skel" />)}
      </div>
    );
  }

  if (status === "error" || !groups) {
    return (
      <section className="sh-card sh-error" role="alert">
        <h2>Couldn't load your orders</h2>
        <p>Check your connection and try again.</p>
        <button type="button" className="sh-btn sh-btn--primary" onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" /> Try again
        </button>
      </section>
    );
  }

  if (!groups.current.length && !groups.past.length) {
    return (
      <section className="sh-card sh-empty" role="status">
        <RacketPlaceholder size={64} />
        <h3>No shop orders yet</h3>
        <p>Rackets you buy in the shop show up here.</p>
        <Link className="sh-btn sh-btn--primary" to={SHOP_HOME_PATH}>Browse the shop</Link>
      </section>
    );
  }

  return (
    <>
      <OrderGroup id="sos-current" title="Current" orders={groups.current} />
      <OrderGroup id="sos-past" title="Past" orders={groups.past} />
    </>
  );
}

function OrderGroup({ id, title, orders }: { id: string; title: string; orders: ShopOrder[] }) {
  if (!orders.length) return null;
  return (
    <section className="sos-group" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul className="sos-list">
        {orders.map((order) => {
          const row = orderRow(order);
          return (
            <li key={row.id}>
              <Link className="sh-card sos-row" to={shopOrderPath(row.id)}>
                <span className="sos-row__img" aria-hidden="true">
                  {row.imageUrl ? <img src={row.imageUrl} alt="" loading="lazy" /> : <RacketPlaceholder size={36} />}
                </span>
                <span className="sos-row__text">
                  <b>{row.title}</b>
                  <span className="sos-row__meta">{row.meta}</span>
                  <span className={`sos-row__status is-${row.tone}`}>{row.status}</span>
                </span>
                <ChevronRight className="sos-row__chev" size={18} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
