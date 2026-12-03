import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronLeft, ShoppingBag } from "lucide-react";

import { SHOP_ORDERS_PATH } from "./shopPaths";
import "./ShopHeader.css";

/** Phones: the shop's own header stands in for the app's (MainLayout's showDesktopNav off). */
export const SHOP_PHONE_QUERY = "(max-width: 767px)";

/** True under 768px, following the window as it's resized. */
export function useIsPhone(): boolean {
  const read = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(SHOP_PHONE_QUERY).matches;
  const [phone, setPhone] = useState(read);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(SHOP_PHONE_QUERY);
    const onChange = () => setPhone(query.matches);
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return phone;
}

interface Props {
  /** "Shop" on the shop home; the racket's name on its page, shown once `showTitle`. */
  title: string;
  /** False keeps the title's space but hides it (the racket page, until its name scrolls away). */
  showTitle?: boolean;
  /** Where back goes when there's no page in this tab's history to go back to. */
  fallback: string;
}

/**
 * The shop's compact header (Shop V1 polish): back, the title and the bag (your orders). 56px and
 * sticky on phones, where it replaces the app's header; under the app's header from 768px.
 */
export default function ShopHeader({ title, showTitle = true, fallback }: Props) {
  const navigate = useNavigate();
  const back = useCallback(() => {
    // react-router keeps the history index in history.state.idx: 0 is the tab's first page here.
    const idx = Number((window.history.state as { idx?: number } | null)?.idx);
    if (Number.isFinite(idx) && idx > 0) navigate(-1);
    else navigate(fallback);
  }, [navigate, fallback]);

  return (
    <header className="shop-header">
      <button type="button" className="shop-header__icon" aria-label="Back" onClick={back}>
        <ChevronLeft size={24} aria-hidden="true" />
      </button>
      <span className={`shop-header__title${showTitle ? " is-shown" : ""}`} aria-hidden={!showTitle || undefined}>
        {title}
      </span>
      <Link className="shop-header__icon" to={SHOP_ORDERS_PATH} aria-label="Your orders">
        <ShoppingBag size={22} aria-hidden="true" />
      </Link>
    </header>
  );
}

/**
 * Whether an element has scrolled up under the sticky header (the racket's name, for the header
 * title). Null element → false.
 */
export function useScrolledPast(element: HTMLElement | null, offset = 56): boolean {
  const [past, setPast] = useState(false);
  useEffect(() => {
    if (!element) {
      setPast(false);
      return undefined;
    }
    const check = () => setPast(element.getBoundingClientRect().bottom <= offset);
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [element, offset]);
  return past;
}
