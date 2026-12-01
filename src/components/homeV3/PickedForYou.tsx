import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { lastRestringOf } from "../../restringing/entryV2.js";
import { listMyOrders, listMyRackets, listServiceTiers, listVendorStrings } from "../../restringing/restringingService.js";
import { softerStringPick, type PickedRow } from "./pickedModel";

type Row = Record<string, unknown>;

/** "Picked for you" rows: the softer version of their last string, when the shop links one. */
export function usePickedForYou(enabled: boolean): PickedRow[] {
  const [rows, setRows] = useState<PickedRow[]>([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const [orders, rackets, tiers] = await Promise.all([
          listMyOrders() as Promise<Row[]>,
          (listMyRackets() as Promise<Row[]>).catch(() => [] as Row[]),
          listServiceTiers() as Promise<Row[]>,
        ]);
        const entry = lastRestringOf(orders) as { order: Row } | null;
        const vendorId = Number(entry?.order.vendor_id) || null;
        if (!vendorId) {
          if (!cancelled) setRows([]);
          return;
        }
        const data = (await listVendorStrings({ vendorId, serviceTierId: undefined })) as { catalog?: Row[] };
        const pick = softerStringPick({ orders, rackets, catalog: data?.catalog ?? [], tiers });
        if (!cancelled) setRows(pick ? [pick] : []);
      } catch {
        if (!cancelled) setRows([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return rows;
}

/** Home v3's "Picked for you": short text rows with one action each. Nothing when empty. */
export function PickedForYou({ rows }: { rows: PickedRow[] }) {
  if (!rows.length) return null;
  return (
    <section className="home-v3-section" aria-labelledby="home-v3-picked-title">
      <div className="home-v3-section__head">
        <h2 id="home-v3-picked-title">Picked for you</h2>
      </div>
      <div className="home-v3-panel">
        {rows.map((row) => (
          <div key={row.key} className="home-v3-picked">
            <span className="home-v3-lesson__main">
              <b>{row.title}</b>
              <span>{row.detail}</span>
            </span>
            {row.href ? (
              <Link className="home-v3-btn home-v3-btn--secondary home-v3-btn--small" to={row.href} aria-label={`${row.cta}: ${row.title}`}>
                {row.cta}
              </Link>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
