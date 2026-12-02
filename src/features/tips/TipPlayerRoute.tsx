import { useCallback } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { TipPlayer } from "./TipPlayer";
import { useTips } from "./useTips";

/**
 * /tips/:slug opened over a page (a Quick tips card, Up next's teaser): the full-screen player.
 * Back (the phone's gesture, or Close) leaves /tips/:slug and shows the page again; a swipe to
 * another tip replaces the URL, so one back always closes.
 */
export default function TipPlayerRoute() {
  const { slug = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const tips = useTips();

  const close = useCallback(() => navigate(-1), [navigate]);
  const toSlug = useCallback(
    (next: string) => navigate(`/tips/${next}`, { replace: true, state: location.state }),
    [location.state, navigate],
  );

  if (!tips) return <div className="tip-player" aria-busy="true" />;
  return <TipPlayer tips={tips} slug={slug} onClose={close} onSlug={toSlug} />;
}
