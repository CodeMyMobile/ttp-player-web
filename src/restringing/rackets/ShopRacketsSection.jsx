import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";

import { formatMoneyCents } from "../playerFlow.js";
import { listVendorRackets } from "../restringingService.js";
import { filterModels, groupRacketModels, modelChips } from "./racketShopModel.js";
import { RacketPlaceholder } from "./RacketPlaceholder.jsx";
import "./ShopRackets.css";

/**
 * The shop's rackets on its page (VITE_SHOP_RACKETS): filter chips, then one card per model
 * in two columns, each opening the racket page, and a "Book a demo" tile that texts or calls
 * the shop (players can't book a demo in the app yet). Nothing when the shop lists none.
 */
export default function ShopRacketsSection({ vendor, slug }) {
  const [rackets, setRackets] = useState(null);
  const [chip, setChip] = useState("all");

  useEffect(() => {
    if (!vendor?.id) return undefined;
    let cancelled = false;
    listVendorRackets(vendor.id)
      .then((rows) => { if (!cancelled) setRackets(rows); })
      .catch(() => { if (!cancelled) setRackets([]); });
    return () => { cancelled = true; };
  }, [vendor?.id]);

  const models = useMemo(() => groupRacketModels(rackets), [rackets]);
  const chips = useMemo(() => modelChips(models), [models]);
  const shown = filterModels(models, chip);
  if (!models.length) return null;

  const demoHref = vendor.sms_href || vendor.phone_href || null;

  return (
    <section className="sr-section" aria-labelledby="sr-title">
      <div className="sr-head">
        <h2 id="sr-title">Rackets</h2>
        <span className="sr-sub">Buy in the app, collect at the shop</span>
      </div>
      {chips.length ? (
        <div className="sr-chips" role="group" aria-label="Filter rackets">
          {chips.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`sr-chip${chip === option.key ? " is-selected" : ""}`}
              aria-pressed={chip === option.key}
              onClick={() => setChip(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="sr-grid">
        {shown.map((model) => (
          <Link key={model.key} className="sr-card" to={`/${slug}/rackets/${model.key}`}>
            <span className="sr-card__img">
              {model.imageUrl ? <img src={model.imageUrl} alt="" loading="lazy" /> : <RacketPlaceholder size={72} />}
            </span>
            <span className="sr-card__brand">{model.brand}</span>
            <b className="sr-card__name">{model.name}</b>
            {model.specLine ? <span className="sr-card__spec">{model.specLine}</span> : null}
            <span className="sr-card__price">{model.priceVaries ? "from " : ""}{formatMoneyCents(model.fromCents)}</span>
            {model.pointsToEarn > 0 ? <span className="sr-card__points">Earn {model.pointsToEarn} points</span> : null}
          </Link>
        ))}
        {demoHref ? (
          <a className="sr-card sr-card--demo" href={demoHref}>
            <span className="sr-demo__icon" aria-hidden="true"><MessageCircle size={20} /></span>
            <b className="sr-card__name">Book a demo</b>
            <span className="sr-card__spec">Try a racket before you buy. {vendor.sms_href ? "Text" : "Call"} us to book one.</span>
          </a>
        ) : null}
      </div>
    </section>
  );
}
