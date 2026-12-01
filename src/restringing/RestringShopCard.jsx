import React from "react";
import { Link } from "react-router-dom";
import { Navigation } from "lucide-react";
import { vendorImageSrc } from "./playerFlow.js";
import { directionsUrl } from "./myOrders.js";
import { shopCardChips, shopCardLine } from "./entryV2.js";
import { vendorProfilePath } from "./vendorProfileRoutes.js";

/**
 * A stringer on the Restring page. The card is a real link to the shop's page (from its
 * name, e.g. /thetennisgarage), so tap, click, Enter and "open in new tab" all work. Its line
 * is "Mar Vista · 0.5 mi · 5.0 ★" and at most two chips (open status, turnaround).
 * Directions is a round icon beside the link, never inside it, so it only opens maps.
 */
export default function RestringShopCard({ vendor, rating = null, now = new Date() }) {
  const directions = directionsUrl(vendor.address);
  const image = vendorImageSrc(vendor);
  const line = shopCardLine(vendor, rating);
  const chips = shopCardChips(vendor, now);
  return (
    <article className="rsx-shop">
      <Link className="rsx-shop__pick" to={vendorProfilePath(vendor)}>
        <span className="rsx-shop__img">
          {image ? <img src={image} alt="" /> : <span aria-hidden="true">🎾</span>}
        </span>
        <span className="rsx-shop__body">
          <b>{vendor.name}</b>
          {line ? <span className="rsx-shop__addr">{line}</span> : null}
          {chips.length ? (
            <span className="rsx-shop__tags">
              {chips.map((chip) => (
                <span key={chip.label} className={`rsx-tag${chip.tone === "green" ? " rsx-tag--green" : ""}`}>{chip.label}</span>
              ))}
            </span>
          ) : null}
        </span>
      </Link>
      {directions ? (
        <a
          className="rsx-shop__dir"
          href={directions}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Directions to ${vendor.name}`}
        >
          <Navigation size={18} aria-hidden="true" />
        </a>
      ) : null}
    </article>
  );
}
