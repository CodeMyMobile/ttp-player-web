import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listMyWallets } from "../restringing/restringingService.js";
import { vendorProfilePath } from "../restringing/vendorProfileRoutes.js";
import { walletDollars, walletExpiryLine, walletPointsParts } from "../restringing/walletSummary.js";

interface ShopWallet {
  vendor: { id: number; name: string | null; image_url: string | null };
  loyalty_enabled: boolean;
  points: number;
  redeemable_cents: number;
  redeem_block_cents: number;
  points_to_next_reward: number;
  credit_cents: number;
  next_expiry: { expires_at: string; points: number } | null;
}

/**
 * Points and store credit at every shop the player has used, on the profile's
 * Purchases tab. Not shown at all until there's something to show, or if the
 * lookup fails: lesson credits below it work the same either way.
 */
export default function ShopWalletsSection() {
  const [wallets, setWallets] = useState<ShopWallet[]>([]);

  useEffect(() => {
    let cancelled = false;
    listMyWallets()
      .then((next: ShopWallet[]) => { if (!cancelled) setWallets(Array.isArray(next) ? next : []); })
      .catch(() => { if (!cancelled) setWallets([]); });
    return () => { cancelled = true; };
  }, []);

  if (!wallets.length) return null;

  return (
    <div className="settings-card">
      <h2 className="settings-card__title">Points & store credit</h2>
      <p className="settings-card__subtitle">What you have to spend at each shop. Use them when you pay.</p>
      <div className="ph-cards">
        {wallets.map((wallet) => {
          const points = walletPointsParts(wallet);
          const expiry = walletExpiryLine(wallet);
          return (
            <div className="ph-card" key={wallet.vendor.id}>
              <div className="ph-card__head">
                <strong className="ph-card__name">{wallet.vendor.name || "Shop"}</strong>
                <Link className="ph-card__coach" to={vendorProfilePath(wallet.vendor)}>Shop page</Link>
              </div>
              {points ? (
                <span className="ph-meter__label"><b>{points.value}</b> · {points.detail}</span>
              ) : null}
              {wallet.credit_cents > 0 ? (
                <span className="ph-meter__label"><b>{walletDollars(wallet.credit_cents)}</b> store credit</span>
              ) : null}
              {expiry ? (
                <div className="ph-card__foot">
                  <span className="ph-card__expiry">{expiry}</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
