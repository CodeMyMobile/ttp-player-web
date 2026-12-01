import { useEffect, useState } from "react";

import { getMatchPoints } from "../../restringing/restringingService.js";
import { vendorProfilePath } from "../../restringing/vendorProfileRoutes.js";

// The Garage is the shop that funds match points; its page is /<its slug>. Asked once per
// visit and shared, since the tab bar is on every page.
let pending: Promise<string | null> | null = null;

const loadGaragePath = (): Promise<string | null> => {
  if (!pending) {
    pending = (getMatchPoints() as Promise<{ enabled?: boolean; vendor?: { name?: string } | null } | null>)
      .then((summary) => (summary?.vendor?.name ? vendorProfilePath({ name: summary.vendor.name }) : null))
      .catch(() => {
        pending = null;
        return null;
      });
  }
  return pending;
};

/** The Garage's page in the app (e.g. /thetennisgarage), or null while unknown or off. */
export function useGaragePath(enabled: boolean): string | null {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    void loadGaragePath().then((next) => {
      if (!cancelled) setPath(next);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return enabled ? path : null;
}
