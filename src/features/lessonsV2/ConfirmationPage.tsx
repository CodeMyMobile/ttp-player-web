import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { Check, ChevronRight, Gift, Share2, Users, X } from "lucide-react";

import MainLayout from "../../components/MainLayout";
import { Avatar } from "../../components/Avatar";
import { WeatherIcon } from "../../components/homeV3/WeatherIcon";
import { weatherView } from "../../components/homeV3/weatherModel";
import { getClassPage, shareClass, type ClassPack, type ClassPage } from "../../api/lessonClasses";
import { fetchPackageCredits } from "../../api/playerPackages";
import { listTips, type Tip } from "../../api/tips";
import { getStoredAuthToken } from "../../services/authToken";
import { getStoredLocation } from "../../utils/userLocation";
import { isShopV1Enabled } from "../../utils/featureFlags";
import { packageAllowsLessonCreditType } from "../../utils/lessonPricing";
import { lessonClassPath } from "../../utils/lessonsPaths";
import { googleCalendarUrl, icsContent } from "../matchDetails/matchDetailsModel";
import { directionsUrl, isAppleMobile } from "../shop/shopCheckoutModel";
import { useIsPhone } from "../shop/ShopHeader";
import { packToUse, type PackToUse } from "./bookingSheetModel";
import { todayIn, weatherLine, whenLine } from "./classPageModel";
import { venueLine } from "./lessonsListModel";
import ClassInviteSheet from "./ClassInviteSheet";
import { bringFriendLine, classCalendarEvent, garageCard, packProgress } from "./confirmationModel";
import "./ConfirmationPage.css";

/** What the booking sheet passes on: a pack bought with this booking, if any. */
export interface ConfirmationState {
  boughtPack?: { lessonCount: number; reward: ClassPack["garage_reward"] } | null;
  usedPack?: boolean;
  /** A class paid on its own: the Garage "Single" points it earns. */
  classReward?: ClassPack["garage_reward"] | null;
}

const downloadIcs = (content: string, filename: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * "You're in" (VITE_LESSONS_V2, docs/LessonDone.dc.html), at /lessons/classes/:id/booked after
 * the booking sheet: when and where with the weather, Add to calendar and Directions; the pack's
 * progress and Book the next one when a pack was bought or used; the Garage credit a new pack
 * earned; Bring a friend; and a quick tip. Opened again later it still shows the booking (just
 * not the "bought a pack" card, which only the sheet knows). Not booked: back to the class.
 */
export default function ConfirmationPage() {
  const { id = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const state = (location.state || {}) as ConfirmationState;
  const [page, setPage] = useState<ClassPage | null>(null);
  const [missing, setMissing] = useState(false);
  const [pack, setPack] = useState<PackToUse | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const position = useMemo(() => getStoredLocation(), []);
  const token = getStoredAuthToken();

  useEffect(() => {
    const controller = new AbortController();
    getClassPage({ id, token, lat: position?.latitude, lng: position?.longitude, signal: controller.signal })
      .then((data) => {
        if (!data?.class) setMissing(true);
        else setPage(data);
      })
      .catch((error) => {
        if (error?.name !== "AbortError") setMissing(true);
      });
    listTips(controller.signal)
      .then((tips) => setTip(tips.find((item) => !item.progress?.completed) ?? tips[0] ?? null))
      .catch(() => setTip(null));
    return () => controller.abort();
  }, [id, position, token]);

  // The pack's classes after this booking, when one was bought or used.
  const coachId = page?.class.coach.id;
  useEffect(() => {
    if (!coachId || !token || !(state.boughtPack || state.usedPack)) return undefined;
    const controller = new AbortController();
    fetchPackageCredits({ token, coachId, includeExpired: false, signal: controller.signal })
      .then((response) => setPack(packToUse(response.purchases ?? [], (types) => packageAllowsLessonCreditType(types, "group"))))
      .catch(() => setPack(null));
    return () => controller.abort();
  }, [coachId, state.boughtPack, state.usedPack, token]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (missing) return <Navigate to={lessonClassPath(id)} replace />;
  if (page && !page.class.booked_by_me) return <Navigate to={lessonClassPath(id)} replace />;

  const close = () => navigate("/lessons");

  if (!page) {
    return (
      <MainLayout showDesktopNav={!isPhone} pageClassName="lc-page">
        <p className="lc-loading" role="status">
          Loading your booking…
        </p>
      </MainLayout>
    );
  }

  const lesson = page.class;
  const weather = weatherView(lesson.weather);
  const event = classCalendarEvent(lesson);
  const apple = isAppleMobile(typeof navigator === "undefined" ? null : navigator);
  const directions = directionsUrl({ lat: lesson.venue.lat, lng: lesson.venue.lng, address: lesson.venue.address }, apple);
  const progress = pack ? packProgress(pack, lesson.coach.first_name) : null;
  const garage = state.boughtPack ? garageCard(state.boughtPack.reward, "pack") : garageCard(state.classReward ?? null, "class");
  const weatherText = weatherLine(lesson.weather, lesson.starts_at);
  const nextClasses = `/lessons?coach=${encodeURIComponent(lesson.coach.slug || String(lesson.coach.id))}`;

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const { url, text } = await shareClass({ id: lesson.id, source: "confirmation", token });
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: lesson.title, text, url });
        } catch (error) {
          if ((error as { name?: string })?.name !== "AbortError") throw error;
        }
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        setToast("Link copied");
      }
    } catch {
      setToast("Couldn't share. Try again.");
    } finally {
      setSharing(false);
    }
  };

  return (
    <MainLayout showDesktopNav={!isPhone} pageClassName="lc-page">
      <header className="lc-head">
        <button type="button" className="lc-close" onClick={close} aria-label="Close">
          <X aria-hidden="true" />
        </button>
      </header>
      <main className="lc-body">
        <div className="lc-hero">
          <span className="lc-hero__check" aria-hidden="true">
            <Check />
          </span>
          <h1 className="lc-hero__title">You&apos;re in</h1>
          <span className="lc-hero__sub">
            {lesson.title}
            {lesson.coach.first_name ? ` with ${lesson.coach.first_name}` : ""}
          </span>
        </div>

        <section className="lc-card">
          <div className="lc-when">
            <Avatar name={lesson.coach.name} src={lesson.coach.photo_url} id={lesson.coach.id} size={44} decorative />
            <span className="lc-when__text">
              <span className="lc-when__time">{whenLine(lesson, todayIn("America/Los_Angeles"))}</span>
              {weatherText ? (
                <span className="lc-when__weather">
                  {weather?.icon ? (
                    <span className="lc-when__icon" aria-hidden="true">
                      <WeatherIcon kind={weather.icon} />
                    </span>
                  ) : null}
                  <span>
                    {weatherText.text}
                    {weatherText.rain ? <span className="lc-when__rain"> · {weatherText.rain}</span> : null}
                  </span>
                </span>
              ) : null}
              {venueLine(lesson) ? <span className="lc-when__where">{venueLine(lesson)}</span> : null}
            </span>
          </div>
          <div className="lc-actions">
            {event ? (
              <div className="lc-calendar">
                <button type="button" className="lc-primary" aria-expanded={calendarOpen} onClick={() => setCalendarOpen((open) => !open)}>
                  Add to calendar
                </button>
                {calendarOpen ? (
                  <div className="lc-calendar__menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        downloadIcs(icsContent(event), `${lesson.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "class"}.ics`);
                        setCalendarOpen(false);
                      }}
                    >
                      Apple or Outlook calendar
                    </button>
                    <a role="menuitem" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer" onClick={() => setCalendarOpen(false)}>
                      Google Calendar
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}
            {directions ? (
              <a className="lc-secondary" href={directions} target="_blank" rel="noreferrer">
                Directions
              </a>
            ) : null}
          </div>
        </section>

        {progress ? (
          <section className="lc-pack">
            <div className="lc-pack__top">
              <span className="lc-pack__title">{progress.title}</span>
              <span className="lc-pack__left">{progress.left}</span>
            </div>
            <div className="lc-pack__bar" role="progressbar" aria-label="Classes used" aria-valuenow={pack?.used} aria-valuemax={pack?.total}>
              {progress.segments.map((segment, index) => (
                <span key={index} className={`lc-pack__seg is-${segment}`} />
              ))}
            </div>
            <span className="lc-pack__detail">
              {progress.detail}
              {pack && pack.left > 0 ? (
                <>
                  {" · "}
                  <Link to={nextClasses}>Book the next one</Link>
                </>
              ) : null}
            </span>
          </section>
        ) : null}

        {garage ? (
          <section className="lc-garage">
            <div className="lc-garage__top">
              <span className="lc-garage__icon" aria-hidden="true">
                <Gift />
              </span>
              <span className="lc-garage__titles">
                <span className="lc-garage__kicker">{garage.kicker}</span>
                <span className="lc-garage__title">{garage.title}</span>
              </span>
            </div>
            <span className="lc-garage__body">{garage.body}</span>
            <div className="lc-garage__actions">
              <Link className="lc-garage__primary" to="/restring">
                Book a restring
              </Link>
              {/* /shop only exists with the Tennis Plan shop on; otherwise it'd be read as a shop slug. */}
              {isShopV1Enabled() ? (
                <Link className="lc-garage__secondary" to="/shop">
                  Shop
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}

        <section className="lc-friend">
          <span className="lc-friend__text">
            <span className="lc-friend__title">Bring a friend</span>
            <span className="lc-friend__body">{bringFriendLine(lesson.spots.left)}</span>
          </span>
          <span className="lc-friend__buttons">
            <button type="button" className="lc-primary lc-friend__share" onClick={() => setInviteOpen(true)}>
              <Users aria-hidden="true" />
              Invite
            </button>
            <button type="button" className="lc-secondary lc-friend__share" onClick={() => void share()} disabled={sharing}>
              <Share2 aria-hidden="true" />
              Share link
            </button>
          </span>
        </section>

        {tip ? (
          <section className="lc-tips">
            <h2 className="lc-tips__title">Before you go</h2>
            <Link className="lc-tip" to={`/tips/${encodeURIComponent(tip.slug)}`}>
              <img className="lc-tip__thumb" src={tip.thumb_url || tip.poster_url} alt="" />
              <span className="lc-tip__text">
                <span className="lc-tip__name">Quick tip: {tip.title}</span>
                {tip.summary ? <span className="lc-tip__summary">{tip.summary}</span> : null}
              </span>
              <ChevronRight className="lc-tip__chevron" aria-hidden="true" />
            </Link>
          </section>
        ) : null}
      </main>
      {inviteOpen ? (
        <ClassInviteSheet
          page={page}
          onClose={() => setInviteOpen(false)}
          onSent={(summary) => {
            setInviteOpen(false);
            setToast(summary);
          }}
        />
      ) : null}
      {toast ? (
        <p className="lc-toast" role="status">
          {toast}
        </p>
      ) : null}
    </MainLayout>
  );
}
