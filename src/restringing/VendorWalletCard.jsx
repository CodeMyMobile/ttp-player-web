import { useEffect, useState } from "react";
import { getMyWallet } from "./restringingService.js";
import { hasWalletToShow, walletDollars, walletEntryLine, walletExpiryLine, walletPointsParts } from "./walletSummary.js";

const HISTORY_ROWS = 5;

const shortDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
};

/**
 * The signed-in player's points and store credit at this shop, with recent
 * history. Hidden when there's nothing to show or the lookup fails: the shop
 * page works the same without it.
 */
export default function VendorWalletCard({ vendorId, vendorName, wallet: givenWallet = undefined }) {
  const [fetchedWallet, setWallet] = useState(null);
  // Passed in when the page already has it (the shop booking v2 points line); fetched otherwise.
  const wallet = givenWallet === undefined ? fetchedWallet : givenWallet;

  useEffect(() => {
    if (!vendorId || givenWallet !== undefined) return undefined;
    let cancelled = false;
    getMyWallet(vendorId)
      .then((next) => { if (!cancelled) setWallet(next); })
      .catch(() => { if (!cancelled) setWallet(null); });
    return () => { cancelled = true; };
  }, [vendorId, givenWallet]);

  if (!hasWalletToShow(wallet)) return null;
  const points = walletPointsParts(wallet);
  const creditCents = Number(wallet.credit_cents || 0);
  const expiryLine = walletExpiryLine(wallet);
  const entries = Array.isArray(wallet.entries) ? wallet.entries.slice(0, HISTORY_ROWS) : [];

  return (
    <section className="vp-card vp-wallet" aria-label={`Your points and store credit at ${vendorName || "this shop"}`}>
      <h2>Your points & credit</h2>
      <div className="vp-wallet-stats">
        {points ? <div className="vp-wallet-stat"><b>{points.value}</b><span>{points.detail}</span></div> : null}
        {creditCents > 0 ? <div className="vp-wallet-stat"><b>{walletDollars(creditCents)}</b><span>store credit</span></div> : null}
      </div>
      {wallet.loyalty_enabled ? (
        <p className="vp-muted">You earn points on what you spend here. Use them, and any store credit, when you pay.</p>
      ) : null}
      {expiryLine ? <p className="vp-muted">{expiryLine}.</p> : null}
      {entries.length ? (
        <ul className="vp-wallet-history">
          {entries.map((entry) => {
            const line = walletEntryLine(entry);
            return (
              <li key={entry.id}>
                <span>{shortDate(entry.created_at)} · {line.label}</span>
                <b>{line.change}</b>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
