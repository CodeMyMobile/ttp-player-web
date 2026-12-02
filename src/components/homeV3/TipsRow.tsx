import { Link } from "react-router-dom";
import type { Tip } from "../../api/tips";
import { TipCard } from "../../features/tips/TipCard";
import { tipHref } from "../../features/tips/tipsModel";
import { useTips } from "../../features/tips/useTips";
import "../../features/tips/Tips.css";

/** Published tips, for the home row and Up next's teaser (one shared copy). Empty on failure. */
export function useHomeTips(enabled: boolean): Tip[] {
  return useTips(enabled) ?? [];
}

/**
 * Home v3's "Quick tips": a sideways row of thumbnails ("Doubles · 0:35", a tick once
 * watched), each opening the full-screen player; See all goes to /tips.
 */
export function TipsRow({ tips }: { tips: Tip[] }) {
  if (!tips.length) return null;
  return (
    <section className="home-v3-section" aria-labelledby="home-v3-tips-title">
      <div className="home-v3-section__head">
        <h2 id="home-v3-tips-title">Quick tips</h2>
        <Link to="/tips">See all</Link>
      </div>
      <div className="tips-strip">
        {tips.slice(0, 8).map((tip) => (
          <TipCard key={tip.slug} tip={tip} to={tipHref(tip.slug)} />
        ))}
      </div>
    </section>
  );
}
