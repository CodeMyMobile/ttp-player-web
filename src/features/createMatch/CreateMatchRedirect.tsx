import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { hasInAppHistory } from "../../utils/backNavigation";
import { prefillFromRouteState } from "./createMatchModel";
import { openNewMatchSheet } from "./openNewMatchSheet";

/**
 * /create (old links, Points' "Organise a match", the + button's actions) and /matches/create
 * (Challenge, Propose a match, Play with this player): the New match sheet over the page the
 * player came from, else over home. /matches/create's { connectIntent } opens it as private
 * singles with that player invited. Rendered only when VITE_CREATE_V2 is on; App keeps the old
 * pages for when it's off.
 */
export default function CreateMatchRedirect() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const prefill = prefillFromRouteState(state);
    if (hasInAppHistory()) navigate(-1);
    else navigate("/", { replace: true });
    // Once the page under it is back.
    setTimeout(() => openNewMatchSheet(prefill), 0);
  }, [navigate, state]);
  return null;
}
