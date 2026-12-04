import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, Search } from "lucide-react";

import MainLayout from "../../components/MainLayout";
import { useIsPhone } from "../shop/ShopHeader";
import { LessonsList } from "./LessonsList";
import "./LessonsList.css";

/**
 * Lessons v2 (VITE_LESSONS_V2). "standalone" is /lessons, from Home: its own header with a back
 * arrow to Home, the title and search, and no Play tabs. "play" is Play's Lessons tab
 * (/group-lessons): the same list under the Play switcher.
 */
export default function LessonsPage({ variant }: { variant: "standalone" | "play" }) {
  const isPhone = useIsPhone();
  const [searchOpen, setSearchOpen] = useState(false);
  const standalone = variant === "standalone";

  const header = (
    <header className={`lv2-head${standalone ? "" : " lv2-head--play"}`}>
      {standalone ? (
        <Link to="/" className="lv2-head__back" aria-label="Back to home">
          <ChevronLeft aria-hidden="true" />
        </Link>
      ) : null}
      <span className="lv2-head__titles">
        <span className="lv2-head__title">Lessons</span>
        <span className="lv2-head__sub">Group classes with local coaches</span>
      </span>
      <button type="button" className="lv2-head__search" aria-label="Search lessons" aria-expanded={searchOpen} onClick={() => setSearchOpen((open) => !open)}>
        <Search aria-hidden="true" />
      </button>
    </header>
  );

  return (
    <MainLayout
      mobileChrome="home"
      showDesktopNav={standalone ? !isPhone : true}
      playSections={!standalone}
      pageClassName="lv2-page"
    >
      {header}
      <LessonsList searchOpen={searchOpen} onCloseSearch={() => setSearchOpen(false)} />
    </MainLayout>
  );
}
