import { Link } from "react-router-dom";
import { progressLabel, readyLine, sinceLine } from "./racketModel";
import type { DueRacket } from "./useRacketDue";

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/**
 * Home v3's "Your racket", only when a racket is due a restring: its name, last setup and
 * matches since, a bar towards the reminder, when it'd be ready and whether points take money
 * off, and Restring (the shop's booking at Review, nothing ordered until Book).
 */
export function YourRacket({ racket, pointsOff }: { racket: DueRacket | null; pointsOff: string | null }) {
  if (!racket) return null;
  const ready = readyLine(racket.turnaroundDays);
  return (
    <section className="home-v3-racket" aria-label="Your racket">
      <div className="home-v3-racket__text">
        <b>{racket.name} is due a restring</b>
        <span>{racket.setup}</span>
        <span>{sinceLine(racket.state)}</span>
      </div>
      <div
        className="home-v3-racket__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={racket.state.percent}
        aria-label={progressLabel(racket.state)}
      >
        <span style={{ width: `${racket.state.percent}%` }} />
      </div>
      <div className="home-v3-racket__foot">
        <span className="home-v3-racket__meta">
          {ready}
          {ready && pointsOff ? " · " : null}
          {pointsOff ? <b>{pointsOff}</b> : null}
        </span>
        {racket.href ? (
          <Link className="home-v3-btn home-v3-btn--primary home-v3-racket__btn" to={racket.href}>
            {racket.priceCents ? `Restring · ${dollars(racket.priceCents)}` : "Restring"}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
