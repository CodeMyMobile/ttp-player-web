import { useEffect } from "react";
import { Coins } from "lucide-react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import MainLayout from "../components/MainLayout";
import { useAuth } from "../context/AuthContext";
import { readViewerId } from "../hooks/useHomeStatus";
import { useHomePoints } from "../features/points/useHomePoints";
import {
  expiryLine,
  formatDollars,
  howToEarn,
  isZeroBalance,
  matchPointsRules,
  plural,
  pointsToCents,
  rewardProgress,
} from "../features/points/pointsMath";
import { walletEntryLine } from "../restringing/walletSummary.js";
import { isHomePointsEnabled } from "../utils/featureFlags";
import "./HomePage.css";
import "../features/points/points.css";
import { useBackOr } from "../utils/backNavigation";

const EARN_LINKS: Record<string, (shopPath: string) => string> = {
  organise: () => "/create",
  play: () => "/matches",
  league: () => "/leagues",
  shop: (shopPath) => shopPath,
};

const shortDate = (value: string | null | undefined): string => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
};

/**
 * /points: the player's points at The Tennis Garage (the shop that funds match points),
 * what they're worth, progress to the next $5 off, how to earn, and the history. Behind
 * VITE_HOME_POINTS like the rest of points on home; with it off, /points goes home.
 */
export default function PointsPage() {
  const { user } = useAuth() as { user?: unknown };
  const viewerId = readViewerId(user);
  const navigate = useNavigate();
  const back = useBackOr("/");
  const location = useLocation();
  const enabled = isHomePointsEnabled();
  const state = useHomePoints({ enabled: enabled && Boolean(viewerId) });

  // "How to earn" links land on that section.
  useEffect(() => {
    if (state.status !== "ready" || location.hash !== "#how-to-earn") return;
    document.getElementById("how-to-earn")?.scrollIntoView({ block: "start" });
  }, [state.status, location.hash]);

  if (!enabled) return <Navigate to="/" replace />;

  const body = () => {
    if (state.status === "loading") {
      return (
        <div className="home-card home-skeleton home-points__skeleton" aria-hidden="true">
          <span className="home-skeleton__line home-skeleton__line--short" />
          <span className="home-skeleton__line home-skeleton__line--big" />
          <span className="home-skeleton__line" />
        </div>
      );
    }
    if (state.status === "error") {
      return <p className="points-page__note">Your points couldn't be loaded. Try again in a moment.</p>;
    }
    if (state.status !== "ready" || !state.wallet || !state.shopName || !state.shopPath) {
      return <p className="points-page__note">Points aren't available right now.</p>;
    }

    const { wallet, shopName, shopPath, summary } = state;
    const points = Number(wallet.points || 0);
    const progress = rewardProgress(wallet);
    const expiring = expiryLine(wallet);
    const creditCents = Number(wallet.credit_cents || 0);
    const entries = Array.isArray(wallet.entries) ? wallet.entries : [];

    return (
      <>
        <section className="home-sec" aria-labelledby="points-balance-title">
          <div className="home-sec__head">
            <h1 id="points-balance-title" className="home-sec__title">Your points at {shopName}</h1>
          </div>
          <div className="home-card home-points__card">
            <div className="home-points__balance">
              <Coins className="home-points__coin" size={22} aria-hidden="true" />
              <span className="home-points__number">{points.toLocaleString()}</span>
              <span className="home-points__worth">
                {points === 1 ? "point" : "points"}, worth {formatDollars(pointsToCents(points, wallet))}
              </span>
            </div>
            {isZeroBalance(wallet) ? (
              <p className="home-points__intro">No points yet. Here's how to start earning them.</p>
            ) : progress.readyCents > 0 ? (
              <p className="home-points__ready">{formatDollars(progress.readyCents)} off ready to use</p>
            ) : null}
            {!isZeroBalance(wallet) ? (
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
            ) : null}
            {expiring ? <p className="home-points__expiry">{expiring}</p> : null}
            {creditCents > 0 ? (
              <p className="points-page__credit">You also have {formatDollars(creditCents)} of store credit at {shopName}.</p>
            ) : null}
            <p className="points-page__note">
              {plural(Number(wallet.redeem_block_points || 100), "point")} is {formatDollars(progress.blockCents)} off. Use them when you pay at {shopName}, in the app or at the counter.
            </p>
            <div className="home-points__actions">
              <Link className="home-btn home-btn--outline" to="/restring">
                {progress.readyCents > 0 ? "Use on a restring" : "Book a restring"}
              </Link>
              <Link className="home-btn home-points__secondary" to={shopPath}>
                Visit the Garage
              </Link>
            </div>
          </div>
        </section>

        <section className="home-sec" id="how-to-earn" aria-labelledby="points-earn-title">
          <div className="home-sec__head">
            <h2 id="points-earn-title" className="home-sec__title">How to earn</h2>
          </div>
          <div className="home-card home-points__card">
            <ul className="home-points__ways">
              {howToEarn(summary, shopName).map((way) => (
                <li key={way.key}>
                  <Link className="home-points__way" to={EARN_LINKS[way.key](shopPath)}>
                    <span className="home-points__way-title">{way.title}</span>
                    <span className="home-points__way-detail">{way.detail}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {matchPointsRules(summary).length ? (
              <div className="points-page__rules">
                <h3 className="points-page__rules-title">How match points work</h3>
                <ul className="points-page__rules-list">
                  {matchPointsRules(summary).map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>

        <section className="home-sec" aria-labelledby="points-history-title">
          <div className="home-sec__head">
            <h2 id="points-history-title" className="home-sec__title">History</h2>
          </div>
          {entries.length ? (
            <ul className="home-card points-page__history">
              {entries.map((entry) => {
                const line = walletEntryLine(entry);
                return (
                  <li key={entry.id}>
                    <span className="points-page__history-main">
                      <span className="points-page__history-label">{line.label}</span>
                      <span className="points-page__history-date">{shortDate(entry.created_at)}</span>
                    </span>
                    <span className={`points-page__history-change${Number(entry.amount) < 0 ? " is-negative" : ""}`}>
                      {line.change}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="points-page__note">Nothing yet. Your points will show here as you earn and use them.</p>
          )}
        </section>
      </>
    );
  };

  return (
    <MainLayout pageClassName="home-v2 points-page" onMobileBack={back}>
      <div className="home-v2__main">{body()}</div>
    </MainLayout>
  );
}
