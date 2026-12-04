import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { CalendarDays, ChevronLeft, Gift, MapPin, Share2, Users } from "lucide-react";

import MainLayout from "../../components/MainLayout";
import { Avatar } from "../../components/Avatar";
import { WeatherIcon } from "../../components/homeV3/WeatherIcon";
import { joinGroupLessonWaitlist, leaveGroupLessonWaitlist } from "../../api/groupLessons";
import { confirmClassCheckout, getClassPage, shareClass, type ClassPage as ClassPageData, type ShareSource } from "../../api/lessonClasses";
import { useAuth } from "../../context/AuthContext.jsx";
import { useAuthDrawer } from "../../context/AuthDrawerContext.jsx";
import BookingSheet, { type Booked } from "./BookingSheet";
import ClassInviteSheet from "./ClassInviteSheet";
import type { ConfirmationState } from "./ConfirmationPage";
import { getStoredAuthToken } from "../../services/authToken";
import { getStoredLocation } from "../../utils/userLocation";
import { legacyClassPath, lessonClassPath } from "../../utils/lessonsPaths";
import { useIsPhone } from "../shop/ShopHeader";
import { directionsUrl, isAppleMobile } from "../shop/shopCheckoutModel";
import { dollars, spotsLabel, venueLine } from "./lessonsListModel";
import {
  circleLine,
  formatChip,
  goingLines,
  levelChip,
  packFromCents,
  packNudge,
  rememberRef,
  todayIn,
  weatherLine,
  whenLine,
} from "./classPageModel";
import "./ClassPage.css";

type Load = { status: "loading" } | { status: "missing" } | { status: "error" } | { status: "ready"; data: ClassPageData };

const sessionStore = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/**
 * A class's page (VITE_LESSONS_V2, docs/LessonClass.dc.html): what, when, the weather, the coach,
 * who's going, sharing, where, the coach's packs, and a sticky Book footer. Public: a shared link
 * opens it signed out. Booking still happens on the existing group lesson page until the lessons
 * v2 booking sheet ships.
 */
export default function ClassPage() {
  const { id = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isPhone = useIsPhone();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const position = useMemo(() => getStoredLocation(), []);
  const { isAuthenticated } = useAuth() as { isAuthenticated: boolean };
  const authDrawer = useAuthDrawer() as { openAuth: (options: Record<string, unknown>) => void };
  const [sheetOpen, setSheetOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  // The waitlist, kept here after joining or leaving so the page needn't reload.
  const [waitlist, setWaitlist] = useState<{ position: number | null; count: number } | null>(null);
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const paidReturn = new URLSearchParams(location.search).get("paid") === "1";

  // Back from a wallet that left the page to confirm (rare): the API checks with Stripe, then the
  // page shows the booking.
  useEffect(() => {
    if (!paidReturn || !isAuthenticated) return;
    const token = getStoredAuthToken();
    if (!token) return;
    confirmClassCheckout({ id: Number(id), token })
      .catch(() => undefined)
      .finally(() => {
        setToast("You're in");
        setReloadKey((key) => key + 1);
        navigate({ pathname: location.pathname }, { replace: true });
      });
    // Runs once per return.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paidReturn, isAuthenticated]);

  // A share or invite link's ?ref=, kept so the booking can be credited to it.
  useEffect(() => {
    rememberRef(id, new URLSearchParams(location.search).get("ref"), sessionStore());
  }, [id, location.search]);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ status: "loading" });
    getClassPage({ id, token: getStoredAuthToken(), lat: position?.latitude, lng: position?.longitude, signal: controller.signal })
      .then((data) => setLoad(data?.class ? { status: "ready", data } : { status: "missing" }))
      .catch((error) => {
        if (error?.name === "AbortError") return;
        setLoad({ status: error?.status === 404 ? "missing" : "error" });
      });
    return () => controller.abort();
  }, [id, position, reloadKey]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const goBack = () => {
    if (window.history.length > 1 && location.key !== "default") navigate(-1);
    else navigate("/lessons");
  };

  const share = async (source: ShareSource) => {
    if (load.status !== "ready" || sharing) return;
    setSharing(true);
    try {
      const { url, text } = await shareClass({ id: load.data.class.id, source, token: getStoredAuthToken() });
      if (typeof navigator.share === "function") {
        try {
          await navigator.share({ title: load.data.class.title, text, url });
        } catch (error) {
          // Closing the share sheet isn't an error.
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

  const header = (
    <header className="cp-head">
      <button type="button" className="cp-head__icon" onClick={goBack} aria-label="Back">
        <ChevronLeft aria-hidden="true" />
      </button>
      <span className="cp-head__title">Class details</span>
      <button
        type="button"
        className="cp-head__icon"
        onClick={() => share("header")}
        disabled={load.status !== "ready" || sharing || load.data.class.cancelled}
        aria-label="Share class"
      >
        <Share2 aria-hidden="true" />
      </button>
    </header>
  );

  if (load.status !== "ready") {
    return (
      <MainLayout showDesktopNav={!isPhone} pageClassName="cp-page">
        {header}
        <main className="cp-body">
          {load.status === "loading" ? (
            <p className="cp-note" role="status">
              Loading class…
            </p>
          ) : (
            <section className="cp-card cp-missing" role="alert">
              <p className="cp-missing__title">{load.status === "missing" ? "This class isn't available" : "Couldn't load this class"}</p>
              {load.status === "error" ? (
                <button type="button" className="cp-button-secondary" onClick={() => setReloadKey((key) => key + 1)}>
                  Try again
                </button>
              ) : null}
              <Link className="cp-button-secondary" to="/lessons">
                See all classes
              </Link>
            </section>
          )}
        </main>
      </MainLayout>
    );
  }

  const { data } = load;
  const lesson = data.class;
  const spots = spotsLabel(lesson);
  const weather = weatherLine(lesson.weather, lesson.starts_at);
  const going = goingLines(data.going);
  const circle = circleLine(data.circle_fits, lesson);
  const nudge = packNudge(data.packs, lesson.coach.first_name);
  const packFrom = packFromCents(data.packs);
  const directions = directionsUrl({ lat: lesson.venue.lat, lng: lesson.venue.lng, address: lesson.venue.address }, isAppleMobile(typeof navigator === "undefined" ? null : navigator));
  const certs = lesson.coach.certifications.join(" · ");
  const stats = [
    data.coach_stats.classes_this_year ? { value: data.coach_stats.classes_this_year, label: "classes this year" } : null,
    data.coach_stats.players_coached ? { value: data.coach_stats.players_coached, label: "players coached" } : null,
  ].filter((stat): stat is { value: number; label: string } => stat !== null);
  const faces = data.going.players.filter((person) => !person.is_you).slice(0, 3);
  const bookTo = legacyClassPath(lesson.id);
  const waitlistOpen = lesson.spots.full && lesson.waitlist_open !== false && !lesson.booked_by_me;
  const myPosition = waitlist ? waitlist.position : data.my_waitlist_position ?? null;
  const waitingCount = waitlist ? waitlist.count : lesson.spots.waitlist_count;

  const joinWaitlist = async () => {
    if (!isAuthenticated) {
      authDrawer.openAuth({ mode: "signin", reason: "Sign in to join the waitlist." });
      return;
    }
    const token = getStoredAuthToken();
    if (!token || waitlistBusy) return;
    setWaitlistBusy(true);
    try {
      const result = await joinGroupLessonWaitlist({ token, lessonId: lesson.id });
      setWaitlist({ position: result.waitlist_position, count: result.waitlist_count });
      setToast(`You're #${result.waitlist_position} on the waitlist.`);
    } catch (error) {
      const code = (error as { data?: { error?: string } } | null)?.data?.error || (error as Error | null)?.message;
      if (code === "lesson_not_full") {
        setToast("A spot just opened. You can book it now.");
        setReloadKey((key) => key + 1);
      } else if (code === "already_waitlisted") {
        setReloadKey((key) => key + 1);
      } else {
        setToast("Couldn't join the waitlist. Try again.");
      }
    } finally {
      setWaitlistBusy(false);
    }
  };

  const leaveWaitlist = async () => {
    const token = getStoredAuthToken();
    if (!token || waitlistBusy) return;
    setWaitlistBusy(true);
    try {
      await leaveGroupLessonWaitlist({ token, lessonId: lesson.id });
      setWaitlist({ position: null, count: Math.max(waitingCount - 1, 0) });
      setToast("You've left the waitlist.");
    } catch {
      setToast("Couldn't leave the waitlist. Try again.");
    } finally {
      setWaitlistBusy(false);
    }
  };
  // In-app booking needs a price; a full class's waitlist stays on the existing page for now.
  const canBookHere = !lesson.spots.full && lesson.price_cents !== null && lesson.price_cents > 0;
  const openBooking = () => {
    if (!isAuthenticated) {
      authDrawer.openAuth({ mode: "signin", reason: "Sign in to book this class." });
      return;
    }
    setSheetOpen(true);
  };
  const booked = (result: Booked) => {
    setSheetOpen(false);
    if (result.processing) {
      setToast("Your payment is going through. We'll confirm your spot.");
      setReloadKey((key) => key + 1);
      return;
    }
    const pack = result.choice.packId ? data.packs.find((item) => item.id === result.choice.packId) : null;
    const state: ConfirmationState = {
      boughtPack: pack ? { lessonCount: pack.lesson_count, reward: pack.garage_reward } : null,
      usedPack: Boolean(result.usedPack),
      // A class paid on its own earns the Garage's "Single" points; a pack's class doesn't.
      classReward: !result.choice.packId && !result.usedPack ? result.choice.reward : null,
    };
    navigate(`${lessonClassPath(lesson.id)}/booked`, { state });
  };

  return (
    <MainLayout showDesktopNav={!isPhone} pageClassName="cp-page">
      {header}
      <main className="cp-body">
        {lesson.cancelled ? (
          <p className="cp-cancelled" role="status">
            This class has been cancelled.
          </p>
        ) : null}

        <section className="cp-card cp-hero">
          <div className="cp-chips">
            <span className="cp-chip cp-chip--level">{levelChip(lesson)}</span>
            <span className="cp-chip">{formatChip(lesson)}</span>
          </div>
          <h1 className="cp-title">{lesson.title}</h1>
          <div className="cp-facts">
            <span className="cp-fact">
              <CalendarDays className="cp-fact__icon" aria-hidden="true" />
              {whenLine(lesson, todayIn("America/Los_Angeles"))}
            </span>
            {weather ? (
              <span className="cp-fact">
                <span className="cp-fact__icon cp-fact__weather" aria-hidden="true">
                  {weather.icon ? <WeatherIcon kind={weather.icon} /> : null}
                </span>
                <span>
                  {weather.text}
                  {weather.rain ? <span className="cp-rain"> · {weather.rain}</span> : null}
                </span>
              </span>
            ) : null}
            {venueLine(lesson) ? (
              <span className="cp-fact">
                <MapPin className="cp-fact__icon" aria-hidden="true" />
                {venueLine(lesson)}
              </span>
            ) : null}
            {spots && !lesson.cancelled ? (
              <span className="cp-fact">
                <Users className="cp-fact__icon" aria-hidden="true" />
                <span className={`cp-spots cp-spots--${spots.tone}`}>
                  {lesson.spots.full && myPosition
                    ? `Full · you're #${myPosition} on the waitlist`
                    : lesson.spots.full && waitingCount
                      ? `Full · ${waitingCount} on the waitlist`
                      : spots.text}
                </span>
              </span>
            ) : null}
          </div>
        </section>

        <section className="cp-card cp-coach" aria-label="Coach">
          <div className="cp-coach__row">
            <Avatar name={lesson.coach.name} src={lesson.coach.photo_url} id={lesson.coach.id} size={56} decorative />
            <span className="cp-coach__names">
              <span className="cp-coach__label">Your coach</span>
              <span className="cp-coach__name">{lesson.coach.name || "Coach"}</span>
              {certs ? <span className="cp-coach__certs">{certs}</span> : null}
            </span>
            <Link className="cp-link" to={`/coaches/${lesson.coach.id}`}>
              Profile
            </Link>
          </div>
          {stats.length ? (
            <div className="cp-stats">
              {stats.map((stat) => (
                <div key={stat.label} className="cp-stat">
                  <span className="cp-stat__value">{stat.value}</span>
                  <span className="cp-stat__label">{stat.label}</span>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {lesson.description || lesson.what_to_bring.length ? (
          <section className="cp-card">
            <h2 className="cp-h2">What you&apos;ll do</h2>
            {lesson.description ? <p className="cp-text">{lesson.description}</p> : null}
            {lesson.what_to_bring.length ? (
              <div className="cp-bring" aria-label="What to bring">
                {lesson.what_to_bring.map((item) => (
                  <span key={item} className="cp-bring__item">
                    {item}
                  </span>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        <section className={`cp-card cp-going${data.going.count ? "" : " cp-going--empty"}`}>
          {faces.length ? (
            <span className="cp-faces" aria-hidden="true">
              {faces.map((person) => (
                <Avatar key={person.id} name={person.first_name} src={person.photo_url} id={person.id} size={32} decorative className="cp-faces__face" />
              ))}
            </span>
          ) : null}
          <span className="cp-going__text">
            <span className="cp-going__title">{going.title}</span>
            {going.detail ? <span className="cp-going__detail">{going.detail}</span> : null}
          </span>
        </section>

        {!lesson.cancelled ? (
          <section className="cp-card cp-share">
            <h2 className="cp-h2">Know someone who&apos;d like this?</h2>
            <p className="cp-text cp-text--muted">Send them the class. Better with friends.</p>
            {circle && data.circle_fits ? (
              <div className="cp-share__circle">
                <span className="cp-faces" aria-hidden="true">
                  {data.circle_fits.players.map((person) => (
                    <Avatar key={person.id} name={person.first_name} src={person.photo_url} id={person.id} size={28} decorative className="cp-faces__face" />
                  ))}
                </span>
                <span className="cp-share__line">{circle}</span>
              </div>
            ) : null}
            <div className="cp-share__buttons">
              {isAuthenticated ? (
                <button type="button" className="cp-button-primary" onClick={() => setInviteOpen(true)}>
                  <Users className="cp-button__icon" aria-hidden="true" />
                  Invite from my circle
                </button>
              ) : null}
              <button type="button" className="cp-button-secondary" onClick={() => share("class_page")} disabled={sharing}>
                <Share2 className="cp-button__icon" aria-hidden="true" />
                Share link
              </button>
            </div>
          </section>
        ) : null}

        {lesson.venue.name || directions ? (
          <section className="cp-card cp-where" aria-label="Where">
            <div className="cp-map" role="img" aria-label={`Map showing ${lesson.venue.name || "the park"}`}>
              <span className="cp-map__road cp-map__road--a" />
              <span className="cp-map__road cp-map__road--b" />
              <MapPin className="cp-map__pin" aria-hidden="true" />
            </div>
            <div className="cp-where__row">
              <span className="cp-where__names">
                <span className="cp-where__name">{lesson.venue.name || "Venue"}</span>
                {lesson.venue.address ? <span className="cp-where__address">{lesson.venue.address}</span> : null}
              </span>
              {directions ? (
                <a className="cp-directions" href={directions} target="_blank" rel="noreferrer">
                  Directions
                </a>
              ) : null}
            </div>
          </section>
        ) : null}

        {nudge && !lesson.cancelled ? (
          <section className="cp-nudge">
            <span className="cp-nudge__icon" aria-hidden="true">
              <Gift />
            </span>
            <span className="cp-nudge__text">
              <span className="cp-nudge__title">{nudge.title}</span>
              <span className="cp-nudge__body">{nudge.body}</span>
            </span>
          </section>
        ) : null}

        <p className="cp-note">{lesson.cancellation_policy}</p>
      </main>

      {!lesson.cancelled ? (
        <div className="cp-footer">
          {lesson.booked_by_me ? (
            <>
              <span className="cp-footer__price">
                <span className="cp-footer__amount cp-footer__amount--booked">You&apos;re booked</span>
              </span>
              <Link className="cp-book" to={bookTo}>
                View booking
              </Link>
            </>
          ) : waitlistOpen ? (
            <>
              <span className="cp-footer__price">
                <span className="cp-footer__amount cp-footer__amount--wait">{myPosition ? `You're #${myPosition}` : "Class full"}</span>
                <span className="cp-footer__pack">
                  {myPosition ? "on the waitlist" : waitingCount ? `${waitingCount} on the waitlist` : "Be first on the waitlist"}
                </span>
              </span>
              {myPosition ? (
                <button type="button" className="cp-book cp-book--quiet" onClick={() => void leaveWaitlist()} disabled={waitlistBusy}>
                  {waitlistBusy ? "Leaving…" : "Leave waitlist"}
                </button>
              ) : (
                <button type="button" className="cp-book" onClick={() => void joinWaitlist()} disabled={waitlistBusy}>
                  {waitlistBusy ? "Joining…" : "Join waitlist"}
                </button>
              )}
            </>
          ) : lesson.spots.full ? (
            <>
              <span className="cp-footer__price">
                <span className="cp-footer__amount cp-footer__amount--wait">Class full</span>
                <span className="cp-footer__pack">No waitlist for this class</span>
              </span>
              <button type="button" className="cp-book" disabled>
                Full
              </button>
            </>
          ) : (
            <>
              <span className="cp-footer__price">
                {dollars(lesson.price_cents) ? <span className="cp-footer__amount">{dollars(lesson.price_cents)}</span> : null}
                {packFrom ? <span className="cp-footer__pack">or {dollars(packFrom)} with a pack</span> : null}
              </span>
              {canBookHere ? (
                <button type="button" className="cp-book" onClick={openBooking}>
                  Book
                </button>
              ) : (
                <Link className="cp-book" to={bookTo}>
                  Book
                </Link>
              )}
            </>
          )}
        </div>
      ) : null}

      {inviteOpen ? (
        <ClassInviteSheet
          page={data}
          onClose={() => setInviteOpen(false)}
          onSent={(summary) => {
            setInviteOpen(false);
            setToast(summary);
          }}
        />
      ) : null}

      {sheetOpen ? <BookingSheet page={data} onClose={() => setSheetOpen(false)} onBooked={booked} /> : null}

      {toast ? (
        <p className="cp-toast" role="status">
          {toast}
        </p>
      ) : null}
    </MainLayout>
  );
}
