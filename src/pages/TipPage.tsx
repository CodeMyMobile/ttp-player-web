import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import MainLayout from "../components/MainLayout";
import { TipVideoPlayer } from "../components/tips/TipVideoPlayer";
import { getTip, listTips, type Tip } from "../api/tips";
import { moreTips, tipHref, tipMetaLine } from "../features/tips/tipsModel";
import { TipCard } from "../features/tips/TipCard";
import "../features/tips/Tips.css";

/**
 * One tip video (/tips/:slug): the player, what it's about, the coach who made it, and more
 * tips (the same category first). Public: no sign-in needed.
 */
export default function TipPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [tip, setTip] = useState<Tip | null>(null);
  const [all, setAll] = useState<Tip[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    const controller = new AbortController();
    setState("loading");
    getTip(slug, controller.signal)
      .then((found) => {
        setTip(found);
        setState("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setState("missing");
      });
    listTips(controller.signal).then(setAll, () => setAll([]));
    window.scrollTo(0, 0);
    return () => controller.abort();
  }, [slug]);

  const more = useMemo(() => (tip ? moreTips(all, tip) : []), [all, tip]);
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate("/tips"));

  return (
    <MainLayout
      mobileChrome="default"
      onMobileBack={back}
      mobileCenter={<span className="text-base font-bold text-slate-900">Tip</span>}
      hideMobileLocation
    >
      <div className="tips-page tip-page">
        {state === "loading" ? <div className="tip-page__player tip-page__player--loading" aria-busy="true" /> : null}
        {state === "missing" ? (
          <div className="tips-empty">
            <p>That tip isn&apos;t here any more.</p>
            <Link to="/tips">See all tips</Link>
          </div>
        ) : null}
        {tip && state === "ready" ? (
          <>
            <TipVideoPlayer key={tip.slug} className="tip-page__player" src={tip.video_url} poster={tip.poster_url} title={tip.title} />
            <div className="tip-page__text">
              <p className="tip-page__meta">{tipMetaLine(tip)}</p>
              <h1 className="tip-page__title">{tip.title}</h1>
              {tip.summary ? <p className="tip-page__summary">{tip.summary}</p> : null}
              {tip.coach ? (
                <Link className="tip-page__coach" to={`/coaches/${tip.coach.id}`}>
                  {tip.coach.photo_url ? (
                    <img src={tip.coach.photo_url} alt="" />
                  ) : (
                    <span className="tip-page__coach-initials" aria-hidden="true">
                      {tip.coach.name
                        .split(/\s+/)
                        .map((word) => word[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </span>
                  )}
                  <span>
                    <span className="tip-page__coach-label">Coach</span>
                    <b>{tip.coach.name}</b>
                  </span>
                </Link>
              ) : null}
            </div>
            {more.length ? (
              <section className="tip-page__more" aria-labelledby="tip-more-title">
                <div className="tips-head">
                  <h2 id="tip-more-title">More tips</h2>
                  <Link to="/tips">See all</Link>
                </div>
                <div className="tips-strip">
                  {more.map((other) => (
                    <TipCard key={other.slug} tip={other} to={tipHref(other.slug)} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </div>
    </MainLayout>
  );
}
