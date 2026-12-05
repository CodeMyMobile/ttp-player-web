import { Coins } from "lucide-react";
import { Link } from "react-router-dom";

import type { HomePointsState } from "./useHomePoints";
import { expiryLine, formatDollars, howToEarn, isZeroBalance, plural, pointsToCents, rewardProgress } from "./pointsMath";
import "./points.css";

/** Where each way to earn goes from home. */
const EARN_LINKS: Record<string, (shopPath: string) => string> = {
  organise: () => "/create",
  play: () => "/matches",
  league: () => "/leagues",
  shop: (shopPath) => shopPath,
};

/**
 * "Your points" on home, between Up next and Action needed: the balance at The Tennis
 * Garage and what it's worth, money off ready to use (or progress to the next $5 off),
 * points about to expire, and two buttons. With no points there, "Start earning points"
 * with the ways to earn instead. A skeleton the card's height while it loads; nothing at
 * all when points are off or the lookup failed, so home never breaks.
 */
export function PointsCard({ state }: { state: HomePointsState }) {
  if (state.status === "loading") {
    return (
      <section className="home-sec home-points" aria-busy="true" aria-label="Your points">
        <div className="home-sec__head">
          <h2 className="home-sec__title">Your points</h2>
        </div>
        <div className="home-card home-skeleton home-points__skeleton" aria-hidden="true">
          <span className="home-skeleton__line home-skeleton__line--short" />
          <span className="home-skeleton__line home-skeleton__line--big" />
          <span className="home-skeleton__line" />
          <span className="home-skeleton__line home-skeleton__line--short" />
        </div>
      </section>
    );
  }
  if (state.status !== "ready" || !state.wallet || !state.shopName || !state.shopPath) return null;

  const { wallet, shopName, shopPath, summary } = state;

  if (isZeroBalance(wallet)) {
    const ways = howToEarn(summary, shopName);
    return (
      <section className="home-sec home-points" aria-labelledby="home-points-title">
        <div className="home-sec__head">
          <h2 id="home-points-title" className="home-sec__title">Start earning points</h2>
          <Link className="home-sec__link" to="/points">How it works</Link>
        </div>
        <div className="home-card home-points__card">
          <p className="home-points__intro">
            Earn points you can spend at {shopName}. {plural(Number(wallet.redeem_block_points) || 100, "point")} is{" "}
            {formatDollars(rewardProgress(wallet).blockCents)} off.
          </p>
          <ul className="home-points__ways">
            {ways.map((way) => (
              <li key={way.key}>
                <Link className="home-points__way" to={EARN_LINKS[way.key](shopPath)}>
                  <span className="home-points__way-title">{way.title}</span>
                  <span className="home-points__way-detail">{way.detail}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  const points = Number(wallet.points || 0);
  const progress = rewardProgress(wallet);
  const expiring = expiryLine(wallet);
  const ready = progress.readyCents > 0;

  return (
    <section className="home-sec home-points" aria-labelledby="home-points-title">
      <div className="home-sec__head">
        <h2 id="home-points-title" className="home-sec__title">Your points</h2>
        <Link className="home-sec__link" to="/points#how-to-earn">How to earn</Link>
      </div>
      <div className="home-card home-points__card">
        <div className="home-points__balance">
          <Coins className="home-points__coin" size={22} aria-hidden="true" />
          <span className="home-points__number">{points.toLocaleString()}</span>
          <span className="home-points__worth">
            {points === 1 ? "point" : "points"}, worth {formatDollars(pointsToCents(points, wallet))} at {shopName}
          </span>
        </div>

        {ready ? (
          <p className="home-points__ready">{formatDollars(progress.readyCents)} off ready to use</p>
        ) : (
          <div className="home-points__progress">
            <p className="home-points__to-next">
              {plural(progress.toNext, "more point")} to your next {formatDollars(progress.blockCents)} off
            </p>
            <div
              className="home-points__bar"
              role="progressbar"
              aria-valuenow={progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Progress to your next ${formatDollars(progress.blockCents)} off`}
            >
              <div className="home-points__bar-fill" style={{ width: `${Math.max(progress.percent, 2)}%` }} />
            </div>
          </div>
        )}

        {expiring ? <p className="home-points__expiry">{expiring}</p> : null}

        <div className="home-points__actions">
          <Link className="home-btn home-btn--outline" to="/restring">
            {ready ? "Use on a restring" : "Book a restring"}
          </Link>
          <Link className="home-btn home-points__secondary" to={shopPath}>
            Visit the Garage
          </Link>
        </div>
      </div>
    </section>
  );
}
