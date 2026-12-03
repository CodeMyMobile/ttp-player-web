import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ShoppingBag } from "lucide-react";

import { getShopHome, type ShopSeller } from "../../api/shop";
import { isShopV1Enabled } from "../../utils/featureFlags";
import { SHOP_HOME_PATH } from "./shopPaths";
import { isShopSeller } from "./shopHomeModel";
import "./ShopHomePage.css";

/**
 * On a shop's own page: "Shop rackets" into the Tennis Plan shop (VITE_SHOP_V1), only on the
 * page of the shop the shop API names as the seller. Nothing while loading, on an error, or for
 * any other shop.
 */
export default function ShopLinkCard({ vendor, slug }: { vendor: { id?: number | string | null } | null; slug: string }) {
  const enabled = isShopV1Enabled();
  const [seller, setSeller] = useState<ShopSeller | null>(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    getShopHome(controller.signal)
      .then((home) => setSeller(home.seller))
      .catch(() => setSeller(null));
    return () => controller.abort();
  }, [enabled]);

  if (!enabled || !isShopSeller(seller, vendor, slug)) return null;

  return (
    <Link className="sh-card sh-service sh-shoplink" to={SHOP_HOME_PATH}>
      <span className="sh-service__icon" aria-hidden="true"><ShoppingBag size={20} /></span>
      <span className="sh-service__text">
        <b>Shop rackets</b>
        <span>Pay in the app, collect here</span>
      </span>
      <ChevronRight size={18} aria-hidden="true" className="sh-shoplink__chev" />
    </Link>
  );
}
