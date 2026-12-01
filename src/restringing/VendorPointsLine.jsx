import { useEffect, useState } from "react";
import { ChevronDown, Coins } from "lucide-react";

import { getMyWallet } from "./restringingService.js";
import { shopPointsLine } from "./walletSummary.js";
import VendorWalletCard from "./VendorWalletCard.jsx";

/**
 * The shop page's slim points line (shop booking v2): "192 points · $5 off ready · Details".
 * Details opens, in place, the player's points and history (VendorWalletCard) and "How
 * points work". A #how-points-work link (the welcome-points text and email) opens it already
 * open, so the page's scroll lands on the explainer. Signed out, the line says what the
 * shop gives and Details shows just the explainer. Nothing at all when the shop has no
 * points and the player holds nothing.
 */
export default function VendorPointsLine({ vendor, isAuthenticated, explainer }) {
  const vendorId = vendor?.id || null;
  const [wallet, setWallet] = useState(null);
  const [open, setOpen] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#how-points-work",
  );

  // Following the link from a page that's already open changes only the hash: open the
  // panel then too, and bring the explainer into view once it's drawn.
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash !== "#how-points-work") return;
      setOpen(true);
      setTimeout(() => document.getElementById("how-points-work")?.scrollIntoView({ block: "start" }), 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !vendorId) {
      setWallet(null);
      return undefined;
    }
    let cancelled = false;
    getMyWallet(vendorId)
      .then((next) => { if (!cancelled) setWallet(next); })
      .catch(() => { if (!cancelled) setWallet(null); });
    return () => { cancelled = true; };
  }, [isAuthenticated, vendorId]);

  // Arriving by the link: the points history loads above the explainer and pushes it down,
  // so land on it again once that's in.
  useEffect(() => {
    if (!wallet || window.location.hash !== "#how-points-work") return;
    document.getElementById("how-points-work")?.scrollIntoView({ block: "start" });
  }, [wallet]);

  const line = shopPointsLine(wallet, vendor?.points);
  if (!line) return null;

  return (
    <section className="vp-card vp-points-line-card" aria-label="Your points">
      <div className="vp-points-line">
        <Coins size={18} aria-hidden="true" className="vp-points-line__coin" />
        <span className="vp-points-line__text">{line}</span>
        <button
          type="button"
          className="vp-points-line__details"
          aria-expanded={open}
          aria-controls="vp-points-details"
          onClick={() => setOpen((value) => !value)}
        >
          Details
          <ChevronDown size={16} aria-hidden="true" className={open ? "is-open" : ""} />
        </button>
      </div>
      {open ? (
        <div id="vp-points-details" className="vp-points-details">
          {wallet ? <VendorWalletCard vendorId={vendorId} vendorName={vendor?.name} wallet={wallet} /> : null}
          {explainer}
        </div>
      ) : null}
    </section>
  );
}
