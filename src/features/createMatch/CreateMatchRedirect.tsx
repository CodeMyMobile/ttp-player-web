import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { hasInAppHistory } from "../../utils/backNavigation";
import { openNewMatchSheet } from "./openNewMatchSheet";

/**
 * /create (old links, Points' "Organise a match", the + button's actions): the New match sheet
 * over the page the player came from, else over home. Rendered only when VITE_CREATE_V2 is on;
 * App keeps the old page for when it's off.
 */
export default function CreateMatchRedirect() {
  const navigate = useNavigate();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (hasInAppHistory()) navigate(-1);
    else navigate("/", { replace: true });
    // Once the page under it is back.
    setTimeout(() => openNewMatchSheet(), 0);
  }, [navigate]);
  return null;
}
