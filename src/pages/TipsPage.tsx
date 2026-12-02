import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import MainLayout from "../components/MainLayout";
import { listTips, type Tip } from "../api/tips";
import { categoryLabel, tipHref } from "../features/tips/tipsModel";
import { TipCard } from "../features/tips/TipCard";
import "../features/tips/Tips.css";

/** Every tip video (/tips), in the admin's order, with category chips once there's more than one. */
export default function TipsPage() {
  const navigate = useNavigate();
  const [tips, setTips] = useState<Tip[] | null>(null);
  const [category, setCategory] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    listTips(controller.signal).then(setTips, () => {
      if (!controller.signal.aborted) setTips([]);
    });
    return () => controller.abort();
  }, []);

  const categories = useMemo(() => [...new Set((tips ?? []).map((tip) => tip.category))], [tips]);
  const shown = (tips ?? []).filter((tip) => !category || tip.category === category);

  return (
    <MainLayout
      mobileChrome="default"
      onMobileBack={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
      mobileCenter={<span className="text-base font-bold text-slate-900">Tips</span>}
      hideMobileLocation
    >
      <div className="tips-page">
        <h1 className="tips-page__title">Tips</h1>
        {categories.length > 1 ? (
          <div className="tips-chips" role="group" aria-label="Category">
            <button type="button" className={`tips-chip${category ? "" : " is-on"}`} aria-pressed={!category} onClick={() => setCategory(null)}>
              All
            </button>
            {categories.map((value) => (
              <button
                key={value}
                type="button"
                className={`tips-chip${category === value ? " is-on" : ""}`}
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
              >
                {categoryLabel(value)}
              </button>
            ))}
          </div>
        ) : null}
        {tips === null ? <div className="tips-grid tips-grid--loading" aria-busy="true" /> : null}
        {tips && !tips.length ? <p className="tips-empty">No tips yet. Check back soon.</p> : null}
        {shown.length ? (
          <div className="tips-grid">
            {shown.map((tip) => (
              <TipCard key={tip.slug} tip={tip} to={tipHref(tip.slug)} />
            ))}
          </div>
        ) : null}
      </div>
    </MainLayout>
  );
}
