import { useEffect, useState } from "react";

import { getMatchPoints, getMyWallet } from "../../restringing/restringingService.js";
import { vendorProfilePath } from "../../restringing/vendorProfileRoutes.js";
import type { MatchPointsSummary, PointsWallet } from "./pointsMath";

export type HomePointsStatus = "off" | "loading" | "ready" | "error";

export interface HomePointsState {
  status: HomePointsStatus;
  /** The match-points summary: whether organising earns, how much, this month's count. */
  summary: MatchPointsSummary | null;
  /** The player's wallet at that shop, with history. Zeros when they have none there. */
  wallet: PointsWallet | null;
  shopName: string | null;
  /** The shop's page in the app, e.g. /thetennisgarage. */
  shopPath: string | null;
}

const OFF: HomePointsState = { status: "off", summary: null, wallet: null, shopName: null, shopPath: null };

/**
 * Points for home: only the wallet at the shop that funds match points (The Tennis
 * Garage today), never a sum across shops. "off" when the flag is off, the player isn't
 * signed in, or match points are off on the server (so no shop is named); "error" when a
 * call fails, which home treats as "show nothing".
 */
export function useHomePoints({ enabled }: { enabled: boolean }): HomePointsState {
  const [state, setState] = useState<HomePointsState>(enabled ? { ...OFF, status: "loading" } : OFF);

  useEffect(() => {
    if (!enabled) {
      setState(OFF);
      return undefined;
    }
    let cancelled = false;
    setState((current) => (current.status === "ready" ? current : { ...OFF, status: "loading" }));
    (async () => {
      try {
        const summary = (await getMatchPoints()) as MatchPointsSummary;
        if (!summary?.enabled || !summary.vendor?.id) {
          if (!cancelled) setState(OFF);
          return;
        }
        const wallet = (await getMyWallet(summary.vendor.id)) as PointsWallet | null;
        if (cancelled) return;
        setState({
          status: "ready",
          summary,
          wallet: wallet || { points: 0, entries: [] },
          shopName: summary.vendor.name,
          shopPath: vendorProfilePath({ name: summary.vendor.name }),
        });
      } catch {
        if (!cancelled) setState({ ...OFF, status: "error" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}
