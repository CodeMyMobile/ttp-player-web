import { useEffect, useState } from "react";

import { getActivityCount } from "../../api/activity";
import { getStoredAuthToken } from "../../services/authToken";
import { lastRestringOf, orderAgainCard, racketDisplayName, stringSetupLine } from "../../restringing/entryV2.js";
import { listMyOrders, listMyRackets, listServiceTiers, listVendorStrings } from "../../restringing/restringingService.js";
import { vendorBookingPath } from "../../restringing/vendorProfileRoutes.js";
import { racketDue, type RacketDue } from "./racketModel";

type Row = Record<string, unknown>;

export interface DueRacket {
  name: string;
  /** "Solinco Hyper-G 17 · 52 lbs" */
  setup: string;
  state: RacketDue;
  vendorId: number | null;
  turnaroundDays: unknown;
  /** Today's price for the same restring (labour plus that string at that shop), in cents. */
  priceCents: number | null;
  /** The shop's booking screen at Review with this racket's last setup filled in. */
  href: string | null;
}

/** At most this many rackets are checked (one activity count each). */
const MAX_RACKETS = 3;

const pickedUpAt = (order: Row): string | null =>
  (order.picked_up_at || order.fulfilled_at || order.created_at || null) as string | null;

/**
 * The racket most due a restring, or null when none is (or on any failure: the card is a
 * nudge, not something to show an error for).
 */
export function useRacketDue(enabled: boolean): { loading: boolean; racket: DueRacket | null } {
  const [state, setState] = useState<{ loading: boolean; racket: DueRacket | null }>({ loading: enabled, racket: null });

  useEffect(() => {
    if (!enabled) {
      setState({ loading: false, racket: null });
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = getStoredAuthToken() ?? undefined;
        const [rackets, orders] = await Promise.all([
          (listMyRackets() as Promise<Row[]>).catch(() => [] as Row[]),
          listMyOrders() as Promise<Row[]>,
        ]);
        // Each saved racket's last restring; an older order with no saved racket counts as one.
        const saved = Array.isArray(rackets) ? rackets : [];
        const candidates = (saved.length ? saved : [null])
          .map((racket) => ({ racket, entry: lastRestringOf(orders, racket) as { order: Row; item: Row } | null }))
          .filter((candidate): candidate is { racket: Row | null; entry: { order: Row; item: Row } } => Boolean(candidate.entry))
          .slice(0, MAX_RACKETS);
        const counted = await Promise.all(
          candidates.map(async (candidate) => {
            const since = pickedUpAt(candidate.entry.order);
            const count = since ? await getActivityCount({ since, token }).catch(() => null) : null;
            return { ...candidate, due: count ? racketDue({ matches: count.matches, since }) : null };
          }),
        );
        const best = counted
          .filter((candidate) => candidate.due?.due)
          .sort((a, b) => (b.due!.matches - a.due!.matches) || (b.due!.days - a.due!.days))[0];
        if (!best) {
          if (!cancelled) setState({ loading: false, racket: null });
          return;
        }
        const { order, item } = best.entry;
        const vendorId = Number(order.vendor_id) || null;
        const [tiers, catalog] = await Promise.all([
          (listServiceTiers() as Promise<Row[]>).catch(() => [] as Row[]),
          vendorId && item.service_tier_id
            ? (listVendorStrings({ vendorId, serviceTierId: item.service_tier_id }) as Promise<{ catalog?: Row[] }>)
                .then((data) => data?.catalog ?? [])
                .catch(() => [] as Row[])
            : Promise.resolve([] as Row[]),
        ]);
        const card = orderAgainCard(best.entry, tiers, catalog) as { priceCents: number } | null;
        const path = vendorBookingPath({ name: order.vendor_name });
        const racketId = best.racket?.id ?? item.player_racket_id ?? null;
        if (cancelled) return;
        setState({
          loading: false,
          racket: {
            name: best.racket?.display_name ? String(best.racket.display_name) : racketDisplayName(item, saved),
            setup: stringSetupLine(item),
            state: best.due!,
            vendorId,
            turnaroundDays: order.vendor_turnaround_days,
            priceCents: card ? card.priceCents : null,
            href: path ? `${path}?start=review${racketId ? `&racket=${encodeURIComponent(String(racketId))}` : ""}` : null,
          },
        });
      } catch {
        if (!cancelled) setState({ loading: false, racket: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}
