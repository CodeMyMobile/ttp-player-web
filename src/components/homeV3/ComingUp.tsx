import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { listMyLeagues, type League } from "../../api/leagues";
import { getStoredAuthToken } from "../../services/authToken";
import { comingUpRows, type ComingUpRow } from "./comingUpModel";

const Chevron = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/** Leagues still taking sign-ups, for "Coming up". Nothing on failure: it's a nudge. */
export function useComingUp(enabled: boolean): ComingUpRow[] {
  const [rows, setRows] = useState<ComingUpRow[]>([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    listMyLeagues({ token: getStoredAuthToken() ?? undefined })
      .then((response) => {
        const sections = (response?.sections ?? {}) as { available?: League[]; mine?: League[] };
        if (!cancelled) setRows(comingUpRows(sections.available ?? [], sections.mine ?? []));
      })
      .catch(() => {
        if (!cancelled) setRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return rows;
}

/** Home v3's "Coming up": slim rows, each to its page. Nothing when there's nothing. */
export function ComingUp({ rows }: { rows: ComingUpRow[] }) {
  if (!rows.length) return null;
  return (
    <section className="home-v3-section" aria-labelledby="home-v3-coming-title">
      <div className="home-v3-section__head">
        <h2 id="home-v3-coming-title">Coming up</h2>
      </div>
      <div className="home-v3-panel">
        {rows.map((row) => (
          <Link key={row.key} className="home-v3-coming" to={row.href}>
            <span className="home-v3-lesson__main">
              <b>{row.title}</b>
              {row.detail ? <span>{row.detail}</span> : null}
            </span>
            <Chevron />
          </Link>
        ))}
      </div>
    </section>
  );
}
