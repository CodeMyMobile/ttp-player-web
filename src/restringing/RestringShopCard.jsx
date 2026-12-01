import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, MapPin, Navigation } from "lucide-react";
import { vendorImageSrc } from "./playerFlow.js";
import { directionsUrl, displayAddress } from "./myOrders.js";
import { distanceLabel } from "./entryV2.js";
import { vendorProfilePath } from "./vendorProfileRoutes.js";

/**
 * A stringer on the Restring page. The card is a real link to the shop's page (from its
 * name, e.g. /thetennisgarage), so tap, click, Enter and "open in new tab" all work.
 * Directions is a separate link beside it, never inside it, so it only opens maps.
 */
export default function RestringShopCard({ vendor, tags = [] }) {
  const directions = directionsUrl(vendor.address);
  const distance = distanceLabel(vendor);
  const image = vendorImageSrc(vendor);
  return (
    <article className="rsx-shop">
      <Link className="rsx-shop__pick" to={vendorProfilePath(vendor)}>
        <span className="rsx-shop__img">
          {image ? <img src={image} alt="" /> : <span aria-hidden="true">🎾</span>}
        </span>
        <span className="rsx-shop__body">
          <b>{vendor.name}</b>
          <span className="rsx-shop__addr">
            <MapPin size={13} aria-hidden="true" />
            {[displayAddress(vendor.address) || "Address pending", distance].filter(Boolean).join(" · ")}
          </span>
          {tags.length ? (
            <span className="rsx-shop__tags">
              {tags.map((tag) => <span key={tag} className="rsx-tag">{tag}</span>)}
            </span>
          ) : null}
          <span className="rsx-shop__cta">See the shop and book</span>
        </span>
        <ChevronRight className="rsx-shop__chev" size={18} aria-hidden="true" />
      </Link>
      {directions ? (
        <a className="rsx-shop__dir" href={directions} target="_blank" rel="noopener noreferrer">
          <Navigation size={14} aria-hidden="true" /> Directions
        </a>
      ) : null}
    </article>
  );
}
