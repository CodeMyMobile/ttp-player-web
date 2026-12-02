import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listTips, type Tip } from "../../api/tips";
import { TipCard } from "../../features/tips/TipCard";
import { tipHref } from "../../features/tips/tipsModel";
import "../../features/tips/Tips.css";

/** Published tips, for the home row. Nothing on failure: it's a nudge. */
export function useHomeTips(enabled: boolean): Tip[] {
  const [tips, setTips] = useState<Tip[]>([]);
  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    listTips(controller.signal).then(setTips, () => {
      if (!controller.signal.aborted) setTips([]);
    });
    return () => controller.abort();
  }, [enabled]);
  return tips;
}

/** Home v3's "Tips": a sideways row of thumbnails, each opening its tip; See all goes to /tips. */
export function TipsRow({ tips }: { tips: Tip[] }) {
  if (!tips.length) return null;
  return (
    <section className="home-v3-section" aria-labelledby="home-v3-tips-title">
      <div className="home-v3-section__head">
        <h2 id="home-v3-tips-title">Tips</h2>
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
