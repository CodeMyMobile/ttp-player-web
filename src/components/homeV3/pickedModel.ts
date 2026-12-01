// Home v3's "Picked for you": for now, one row. After a restring, the softer version of the
// string they had, when the shop links one (restringing_strings.softer_string_id, set in admin)
// and can book it: "Try Hyper-G Soft next time · Softer version of Hyper-G · $43.98 strung".
// The link is the claim; nothing is inferred from names or descriptions. Pure, so it's tested.
import { bookableStrings, tierForString } from "../../restringing/booking/bookingModel.js";
import { lastRestringOf } from "../../restringing/entryV2.js";
import { restringUnitPrice } from "../../restringing/playerFlow.js";
import { vendorBookingPath } from "../../restringing/vendorProfileRoutes.js";

type Row = Record<string, unknown>;

export interface PickedRow {
  key: string;
  title: string;
  detail: string;
  cta: string;
  href: string | null;
}

const clean = (value: unknown): string => String(value ?? "").trim();
const key = (value: unknown) => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The order's racket as a saved racket's id, for the booking link. */
const racketIdFor = (item: Row, rackets: Row[]): unknown =>
  item.player_racket_id ?? rackets.find((racket) => key(racket.display_name) && key(racket.display_name) === key(item.racket_make_model))?.id ?? null;

export const softerStringPick = ({
  orders,
  rackets,
  catalog,
  tiers,
}: {
  orders: Row[];
  rackets: Row[];
  catalog: Row[];
  tiers: Row[];
}): PickedRow | null => {
  const entry = lastRestringOf(orders) as { order: Row; item: Row } | null;
  if (!entry || entry.item.string_id == null) return null;
  const current = catalog.find((row) => String(row.id) === String(entry.item.string_id));
  const softerId = current?.softer_string_id;
  if (!current || softerId == null) return null;
  const softer = (bookableStrings(catalog, tiers) as Row[]).find((row) => String(row.id) === String(softerId));
  if (!softer) return null;
  const tier = tierForString(tiers, softer);
  const price = tier ? (restringUnitPrice(tier, softer) as { unitCents: number }).unitCents : null;
  const sameBrand = key(softer.brand) === key(current.brand);
  const path = vendorBookingPath({ name: entry.order.vendor_name });
  const racketId = racketIdFor(entry.item, rackets);
  return {
    key: `softer-${softer.id}`,
    title: `Try ${sameBrand ? clean(softer.name) : `${clean(softer.brand)} ${clean(softer.name)}`} next time`,
    detail: [`Softer version of ${clean(current.name)}`, price ? `${dollars(price)} strung` : null].filter(Boolean).join(" · "),
    cta: "Use it",
    href: path
      ? `${path}?start=review${racketId ? `&racket=${encodeURIComponent(String(racketId))}` : ""}&string=${encodeURIComponent(String(softer.id))}`
      : null,
  };
};
