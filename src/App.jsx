import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import useReportProfileReferral from "./hooks/useReportProfileReferral";
import { AuthDrawerProvider, useAuthDrawer } from "./context/AuthDrawerContext";
import DashboardPage from "./pages/DashboardPage";
import LandingPage from "./pages/LandingPage";
import HomePage from "./pages/HomePage";
import HomeV3Page from "./pages/HomeV3Page";
import { isCreateV2Enabled, isHomeV2Enabled, isHomeV3Enabled, isLessonsV2Enabled, isMyWeekEnabled, isShopV1Enabled, isVendorPageEnabled } from "./utils/featureFlags";
import ShopOrderPage from "./features/shop/ShopOrderPage";
import ShopOrdersPage from "./features/shop/ShopOrdersPage";
import ShopHomePage from "./features/shop/ShopHomePage";
import ShopProductPage from "./features/shop/ShopProductPage";
import { MY_WEEK_PATH, PLAY_PATH, SCHEDULE_PATH } from "./utils/navTabs";
import { readDirectPage } from "./utils/directPage";
import PlayDatesMatchesApp from "./play-dates/TennisMatchApp";
import PlayDatesInvitationPage from "./play-dates/InvitationPage";
import PlayDatesMatchPage from "./play-dates/pages/MatchPage";
import PlayDatesResetPasswordPage from "./play-dates/pages/ResetPassword";
import PlayDatesCreateMatchPage from "./play-dates/pages/CreateMatchPage";
import PlayDatesCourtFinderPage from "./play-dates/pages/CourtFinder";
import PlayDatesMatchSuccessPreview from "./play-dates/pages/MatchSuccessPreview";
import PlayDatesMatchWaitlistPreview from "./play-dates/pages/MatchWaitlistPreview";
import {
  QueryClientProvider as PlayDatesQueryClientProvider,
  createQueryClient as createPlayDatesQueryClient,
} from "./play-dates/utils/react-query-shim";
import AppNav from "./components/AppNav";
import CreateMatchPage from "./pages/CreateMatchPage";
import CreateMatchSettingsPage from "./pages/CreateMatchSettingsPage";
import CreateMatchReviewPage from "./pages/CreateMatchReviewPage";
import CreateMatchPublishConfirmationPage from "./pages/CreateMatchPublishConfirmationPage";
import CreatePrivateMatchInvitePage from "./pages/CreatePrivateMatchInvitePage";
import FindCoaches from "./pages/FindCoaches";
import FindPlayersPage from "./pages/FindPlayersPage";
import MainLayout from "./components/MainLayout";
import PublicMatchResultsPage from "./pages/PublicMatchResultsPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import LoginPage from "./pages/LoginPage";
import OAuthPhoneCapture, { shouldCaptureProfilePhone } from "./components/OAuthPhoneCapture";
import LessonInvitePage from "./pages/LessonInvitePage";
import CoachProfilePage from "./pages/CoachProfilePage";
import TipsPage from "./pages/TipsPage";
import TipPage from "./pages/TipPage";
import TipPlayerRoute from "./features/tips/TipPlayerRoute";
import { tipOverlayBackground } from "./features/tips/tipOverlay";
import PlayerProfilePage from "./pages/PlayerProfilePage";
import PublicProfilePage from "./pages/PublicProfilePage";
import HitRequestPage from "./pages/HitRequestPage";
import CoachLessonRequestPage from "./pages/CoachLessonRequestPage";
import AccountProfilePage from "./pages/AccountProfilePage";
import PlayerMatchProfilePage from "./pages/PlayerMatchProfilePage";
import PlayerMatchProfileEditPage from "./pages/PlayerMatchProfileEditPage";
import AvailabilityPage from "./pages/AvailabilityPage";
import LeagueArrangePage from "./pages/LeagueArrangePage";
import LeaguePickPage from "./pages/LeaguePickPage";
import PaymentMethodsPage from "./pages/PaymentMethodsPage";
import PayLinkCheckoutPage from "./pages/PayLinkCheckoutPage";
import BlockedUsersPage from "./pages/BlockedUsersPage";
import BookingConfirmationPage from "./pages/BookingConfirmationPage";
import PurchaseLessonPackagePage from "./pages/PurchaseLessonPackagePage";
import GroupLessonsPage from "./pages/GroupLessonsPage";
import GroupLessonDetailsPage from "./pages/GroupLessonDetailsPage";
import PlayerLessonDetailsPage from "./pages/PlayerLessonDetailsPage";
import MyCoachesPage from "./pages/MyCoachesPage";
import LeaguesPage from "./pages/LeaguesPage";
import LeagueDetailPage from "./pages/LeagueDetailPage";
import LeagueDashboardPage from "./features/leagueDashboard/LeagueDashboardPage";
import MatchBrowserPage from "./pages/MatchBrowserPage";
import TrainingPlanPage from "./pages/TrainingPlanPage";
import PostAvailabilityPage from "./pages/PostAvailabilityPage";
import AvailabilityReviewPage from "./pages/AvailabilityReviewPage";
import CreditsPage from "./pages/CreditsPage";
import NotificationsPage from "./pages/NotificationsPage";
import PointsPage from "./pages/PointsPage";
import RatingQuizPage from "./pages/RatingQuizPage";
import SaveQuizLevelPage from "./pages/SaveQuizLevelPage";
import PlayerCalendar from "./screens/Player/PlayerCalendar";
import PlayPage from "./pages/PlayPage";
import PlaySectionTabs from "./components/PlaySectionTabs";
import { isPlaySectionsEnabled, lastPlaySection, playSectionDestination } from "./utils/playSections";
import LessonsPage from "./features/lessonsV2/LessonsPage";
import ClassPage from "./features/lessonsV2/ClassPage";
import LessonConfirmationPage from "./features/lessonsV2/ConfirmationPage";
import MyWeekPage from "./pages/MyWeekPage";
import LogResultPage from "./pages/log-result";
import ConfirmResultPage from "./pages/log-result/ConfirmResultPage";
import ResultPage from "./pages/log-result/ResultPage";
import MobileHomeBottomNav from "./components/MobileHomeBottomNav";
import PlayerCoachListPage from "./pages/PlayerCoachListPage";
import RestringingClaimPage from "./restringing/RestringingClaimPage";
import RestringingPlayerFlow from "./restringing/RestringingPlayerFlow";
import VendorPublicPage from "./restringing/VendorPublicPage";
import RacketDetailPage from "./restringing/rackets/RacketDetailPage.jsx";
import RestringBookingPage from "./restringing/booking/RestringBookingPage";
import { resolveShareHostId } from "./play-dates/utils/multiMatchCreate";
import { getScrollResetKey } from "./utils/routerScroll";
import {
  hasStoredLocation,
  requestLocationPicker,
  shouldPromptForLocationAfterLogin,
} from "./utils/userLocation";
import "./App.css";
import NewMatchSheetRoot from "./features/createMatch/NewMatchSheet";
import InviteSheetRoot from "./features/inviteSheet/InviteSheet";
import TextsPrompt from "./features/textsPrompt/TextsPrompt";
import LeagueOpponentSheetRoot from "./features/leaguePicker/LeagueOpponentSheet";
import CreateMatchRedirect from "./features/createMatch/CreateMatchRedirect";

const playDatesQueryClient = createPlayDatesQueryClient();

const readStoredObject = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const hasOwnValue = (record, key) =>
  record && Object.prototype.hasOwnProperty.call(record, key);

const pickFirstProfilePhone = (profile, loginResponse, legacyUser) => {
  if (
    hasOwnValue(profile, "phone") ||
    hasOwnValue(profile, "mobile") ||
    hasOwnValue(profile, "phone_number")
  ) {
    return profile?.phone ?? profile?.mobile ?? profile?.phone_number ?? "";
  }

  return (
    loginResponse?.phone ||
    loginResponse?.mobile ||
    loginResponse?.phone_number ||
    legacyUser?.phone ||
    ""
  );
};

const buildPhoneCaptureSession = (authUser) => {
  const personalDetails = readStoredObject("playerPersonalDetails");
  const loginResponse = readStoredObject("authLoginResponse");
  const legacyUser = readStoredObject("user");
  const profile = authUser || loginResponse?.profile || loginResponse?.user || personalDetails || legacyUser || {};

  return {
    ...loginResponse,
    ...profile,
    profile,
    user_id:
      profile?.id ??
      profile?.player_id ??
      loginResponse?.user_id ??
      loginResponse?.player_id ??
      loginResponse?.id ??
      legacyUser?.id ??
      null,
    email: profile?.email || loginResponse?.email || legacyUser?.email || "",
    phone: pickFirstProfilePhone(profile, loginResponse, legacyUser),
    full_name:
      profile?.full_name ||
      profile?.fullName ||
      profile?.name ||
      loginResponse?.full_name ||
      legacyUser?.name ||
      "",
  };
};

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading, establishSession, user } = useAuth();
  const { isOpen: isAuthDrawerOpen } = useAuthDrawer();
  const location = useLocation();
  const [phoneCaptureSession, setPhoneCaptureSession] = useState(() => buildPhoneCaptureSession(user));

  useEffect(() => {
    if (!loading && isAuthenticated) {
      setPhoneCaptureSession(buildPhoneCaptureSession(user));
    }
  }, [isAuthenticated, loading, user]);

  if (loading) {
    return <div className="loading-screen">Loading your dashboard…</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isAuthDrawerOpen && shouldCaptureProfilePhone(phoneCaptureSession)) {
    return (
      <OAuthPhoneCapture
        session={phoneCaptureSession}
        provider={
          localStorage.getItem("oauthPhoneCaptureProvider") ||
          phoneCaptureSession?.oauth_provider ||
          phoneCaptureSession?.provider ||
          "profile"
        }
        onComplete={(nextSession) => {
          establishSession?.(nextSession);
          setPhoneCaptureSession(nextSession);
        }}
      />
    );
  }

  return children;
};

const AuthRedirectRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="loading-screen">Preparing the experience…</div>;
  }

  if (isAuthenticated) {
    const from = location.state?.from;
    const to = from
      ? {
          pathname: from.pathname || "/",
          search: from.search || "",
          hash: from.hash || "",
        }
      : "/";
    return <Navigate to={to} replace state={from?.state} />;
  }

  return children;
};

// Public front door: anonymous visitors get the marketing landing page; authenticated
// users keep the exact same experience as before (ProtectedRoute + Dashboard). Router
// config only — reads existing auth state via useAuth, no auth logic changed.
const RootRoute = () => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <div className="loading-screen">Preparing the experience…</div>;
  }

  if (!isAuthenticated) {
    return <LandingPage />;
  }

  return (
    <ProtectedRoute>
      {isHomeV3Enabled() ? <HomeV3Page /> : isHomeV2Enabled() ? <HomePage /> : <DashboardPage />}
    </ProtectedRoute>
  );
};

const buildMatchesUser = (authUser) => {
  const personalDetails = readStoredObject("playerPersonalDetails");
  const loginResponse = readStoredObject("authLoginResponse");
  const profile = authUser || personalDetails || loginResponse?.profile || loginResponse?.user || {};
  const playerId = resolveShareHostId({
    ...loginResponse,
    ...profile,
    profile: profile?.profile || loginResponse?.profile || profile,
    user: loginResponse?.user,
  });

  return {
    ...profile,
    id: playerId,
    user_id: playerId ?? profile?.user_id ?? loginResponse?.user_id ?? null,
    type: profile?.user_type ?? loginResponse?.user_type ?? 2,
    name:
      profile?.name ||
      profile?.full_name ||
      profile?.fullName ||
      loginResponse?.full_name ||
      profile?.email ||
      "Player",
    email: profile?.email || loginResponse?.email || "",
    phone: profile?.phone || profile?.mobile || loginResponse?.phone || "",
    skillLevel:
      profile?.skillLevel ||
      profile?.skill_level ||
      profile?.usta_rating ||
      loginResponse?.skillLevel ||
      "",
    profile,
  };
};

// Lessons v2's class page; with the flag off, a shared link still opens the class on the
// existing group lesson page.
const LessonClassRoute = () => {
  const { id } = useParams();
  const { search } = useLocation();
  return isLessonsV2Enabled() ? <ClassPage /> : <Navigate to={`/group-lessons/${id}${search}`} replace />;
};

const PlaySectionRedirect = () => {
  const { search } = useLocation();
  return <Navigate to={playSectionDestination(search, isLessonsV2Enabled() ? lastPlaySection() : null)} replace />;
};

const PlayDatesAppRoute = () => {
  const { isAuthenticated, user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const matchesUser = useMemo(() => buildMatchesUser(user), [user]);
  const shouldOpenCreateOnReady = Boolean(location.state?.openNewMatch);
  const [playDatesScreen, setPlayDatesScreen] = useState("browse");
  const isCreatingMatch = playDatesScreen === "create";

  useEffect(() => {
    if (!isAuthenticated) return;
    try {
      localStorage.setItem("user", JSON.stringify(matchesUser));
    } catch {
      // ignore storage errors
    }
  }, [isAuthenticated, matchesUser]);

  const openNewMatch = useCallback(() => {
    window.dispatchEvent(new CustomEvent("play-dates:new-match"));
  }, []);

  return (
    <div
      className={`dashboard-page${isCreatingMatch ? " dashboard-page--playdates-create" : " dashboard-page--tab-bar"}`}
    >
      <AppNav
        onNewMatch={openNewMatch}
        hideMobileNewMatch
        hideMobileNotifications
      />
      <main className="main-layout__content">
        {/* Play › Matches: the switcher on the match list only, not a match or invites. */}
        {location.pathname === "/matches" && playDatesScreen === "browse" ? <PlaySectionTabs /> : null}
        <PlayDatesQueryClientProvider client={playDatesQueryClient}>
          <PlayDatesMatchesApp
            externalUser={isAuthenticated ? matchesUser : null}
            allowStoredUser={isAuthenticated}
            onExternalLogout={logout}
            hideAppHeader
            openCreateOnReady={shouldOpenCreateOnReady}
            onCreateReadyHandled={() => navigate("/matches", { replace: true })}
            onScreenChange={setPlayDatesScreen}
          />
        </PlayDatesQueryClientProvider>
      </main>
      {/* No tab bar over match creation or "Invite players", which has its own send bar. */}
      {!isCreatingMatch && playDatesScreen !== "invite" ? <MobileHomeBottomNav /> : null}
    </div>
  );
};

const PlayDatesProtectedPageRoute = ({ children, pageClassName = "" }) => (
  <ProtectedRoute>
    <div className={`dashboard-page${pageClassName ? ` ${pageClassName}` : ""}`}>
      <AppNav />
      <main className="main-layout__content">
        <PlayDatesQueryClientProvider client={playDatesQueryClient}>
          {children}
        </PlayDatesQueryClientProvider>
      </main>
    </div>
  </ProtectedRoute>
);

const PlayDatesPublicPageRoute = ({ children }) => (
  <PlayDatesQueryClientProvider client={playDatesQueryClient}>
    {children}
  </PlayDatesQueryClientProvider>
);

const LogResultProtectedPageRoute = ({ children }) => (
  <ProtectedRoute>
    <div className="dashboard-page">
      <AppNav />
      <main className="main-layout__content">
        {children}
      </main>
    </div>
  </ProtectedRoute>
);

// A tip opened from a page plays full screen over it: the page keeps rendering from the
// location it came from (features/tips/tipOverlay) while the URL is /tips/:slug.
const AppRoutes = () => {
  const location = useLocation();
  const background = tipOverlayBackground(location);
  return (
    <>
      <AppPageRoutes location={background ?? location} />
      {background ? (
        <Routes>
          <Route path="/tips/:slug" element={<TipPlayerRoute />} />
        </Routes>
      ) : null}
    </>
  );
};

const AppPageRoutes = ({ location }) => (
  <Routes location={location}>
    <Route
      path="/login"
      element={(
        <AuthRedirectRoute>
          <LoginPage />
        </AuthRedirectRoute>
      )}
    />
    <Route
      path="/forgot-password"
      element={(
        <AuthRedirectRoute>
          <ForgotPasswordPage />
        </AuthRedirectRoute>
      )}
    />
    <Route
      path="/li/:token"
      element={<LessonInvitePage />}
    />
    <Route
      path="/hit/:token"
      element={<HitRequestPage />}
    />
    <Route
      path="/pick/:token"
      element={<LeaguePickPage />}
    />
    <Route
      path="/coach-request/:token"
      element={<CoachLessonRequestPage />}
    />
    <Route
      path="/pay/:token"
      element={<PayLinkCheckoutPage />}
    />
    <Route
      path="/restringing/claim"
      element={<RestringingClaimPage />}
    />
    {/* The page is the ladder and always was — its own h1 says so. The old
        path stays as a redirect so existing links and bookmarks survive. */}
    <Route
      path="/match-results"
      element={<Navigate to="/ladder" replace />}
    />
    {/* Wrapped here rather than inside the page: the page module is imported by
        its own unit tests, and MainLayout pulls in AppNav.css, which the node
        test runner cannot load. Chrome belongs to the route either way. */}
    <Route
      path="/ladder"
      element={(
        <MainLayout mobileChrome="home" pageClassName="ladder-page">
          <PublicMatchResultsPage />
        </MainLayout>
      )}
    />
    <Route
      path="/"
      element={<RootRoute />}
    />
    <Route
      path="/matches"
      element={<PlayDatesAppRoute />}
    />
    <Route
      path="/matches/:id/invite"
      element={<PlayDatesAppRoute />}
    />
    <Route
      path="/matches/create"
      element={(
        <ProtectedRoute>
          {/* The New match sheet with that player invited; the old page only with VITE_CREATE_V2=false. */}
          {isCreateV2Enabled() ? <CreateMatchRedirect /> : <CreateMatchPage />}
        </ProtectedRoute>
      )}
    />
    <Route
      path="/matches/create/settings"
      element={(
        <ProtectedRoute>
          <CreateMatchSettingsPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/matches/create/private/invite"
      element={(
        <ProtectedRoute>
          <CreatePrivateMatchInvitePage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/matches/create/review"
      element={(
        <ProtectedRoute>
          <CreateMatchReviewPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/matches/create/published"
      element={(
        <ProtectedRoute>
          <CreateMatchPublishConfirmationPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/log-result"
      element={(
        <LogResultProtectedPageRoute>
          <LogResultPage />
        </LogResultProtectedPageRoute>
      )}
    />
    <Route
      path="/log-result/result/:id"
      element={isHomeV2Enabled() ? (
        <ProtectedRoute>
          <ResultPage />
        </ProtectedRoute>
      ) : <Navigate to="/log-result" replace />}
    />
    <Route
      path="/log-result/confirm/:id"
      element={(
        <ProtectedRoute>
          <ConfirmResultPage />
        </ProtectedRoute>
      )}
    />
    {/* The public site's level quiz hands its result here; see SaveQuizLevelPage. */}
    <Route
      path="/save-level"
      element={(
        <ProtectedRoute>
          <SaveQuizLevelPage />
        </ProtectedRoute>
      )}
    />
    {/* /whats-on is a page on the public site, not here. Sign-in links once sent
        next=/whats-on, which /:vendorSlug read as a stringer called "whats-on"
        and showed the stringer list. Links already out there go home instead. */}
    <Route
      path="/whats-on"
      element={<Navigate to="/" replace />}
    />
    <Route
      path="/rating-quiz"
      element={(
        <ProtectedRoute>
          <MainLayout mobileChrome="home" pageClassName="rating-quiz-shell">
            <RatingQuizPage />
          </MainLayout>
        </ProtectedRoute>
      )}
    />
    <Route
      path="/matches/:id"
      element={(
        <PlayDatesPublicPageRoute>
          <PlayDatesMatchPage />
        </PlayDatesPublicPageRoute>
      )}
    />
    <Route
      path="/create"
      element={(
        <PlayDatesProtectedPageRoute pageClassName="dashboard-page--playdates-create">
          {/* The New match sheet over home; the old page only with VITE_CREATE_V2=false. */}
          {isCreateV2Enabled() ? <CreateMatchRedirect /> : <PlayDatesCreateMatchPage />}
        </PlayDatesProtectedPageRoute>
      )}
    />
    <Route
      path="/courts"
      element={(
        <PlayDatesProtectedPageRoute>
          <PlayDatesCourtFinderPage />
        </PlayDatesProtectedPageRoute>
      )}
    />
    <Route
      path="/invites"
      element={<PlayDatesAppRoute />}
    />
    <Route
      path="/players"
      element={<PlayDatesAppRoute />}
    />
    <Route
      path="/groups"
      element={<PlayDatesAppRoute />}
    />
    <Route
      path="/groups/:id"
      element={<PlayDatesAppRoute />}
    />
    <Route
      path="/invites/:token"
      element={(
        <PlayDatesPublicPageRoute>
          <PlayDatesInvitationPage />
        </PlayDatesPublicPageRoute>
      )}
    />
    <Route
      path="/i/:token"
      element={(
        <PlayDatesPublicPageRoute>
          <PlayDatesInvitationPage />
        </PlayDatesPublicPageRoute>
      )}
    />
    <Route
      path="/m/:token"
      element={(
        <PlayDatesPublicPageRoute>
          <PlayDatesInvitationPage />
        </PlayDatesPublicPageRoute>
      )}
    />
    <Route
      path="/reset-password/:token"
      element={(
        <PlayDatesPublicPageRoute>
          <PlayDatesResetPasswordPage />
        </PlayDatesPublicPageRoute>
      )}
    />
    {import.meta.env.DEV ? (
      <Route
        path="/__preview/match-success"
        element={(
          <PlayDatesPublicPageRoute>
            <PlayDatesMatchSuccessPreview />
          </PlayDatesPublicPageRoute>
        )}
      />
    ) : null}
    {import.meta.env.DEV ? (
      <Route
        path="/__preview/match-waitlist"
        element={(
          <PlayDatesPublicPageRoute>
            <PlayDatesMatchWaitlistPreview />
          </PlayDatesPublicPageRoute>
        )}
      />
    ) : null}
    <Route
      path="/coaches"
      element={(
        <ProtectedRoute>
          <PlayerCoachListPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/my-coaches"
      element={(
        <ProtectedRoute>
          <MyCoachesPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/leagues"
      element={<LeaguesPage />}
    />
    <Route
      path="/leagues/:id"
      element={<LeagueDetailPage />}
    />
    <Route
      path="/leagues/:id/dashboard"
      element={(
        <ProtectedRoute>
          <LeagueDashboardPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/leagues/:id/arrange/:opponentId"
      element={isHomeV2Enabled() ? (
        <ProtectedRoute>
          <LeagueArrangePage />
        </ProtectedRoute>
      ) : <Navigate to="/leagues" replace />}
    />
    <Route
      path="/leagues/:id/match-browser"
      element={(
        <ProtectedRoute>
          <MatchBrowserPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/leagues/:id/post-availability"
      element={(
        <ProtectedRoute>
          <PostAvailabilityPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/leagues/:id/availability-review"
      element={(
        <ProtectedRoute>
          <AvailabilityReviewPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/find-coaches"
      element={<FindCoaches />}
    />
    <Route
      path="/training-plan"
      element={<TrainingPlanPage />}
    />
    <Route
      path="/restring"
      element={<RestringingPlayerFlow />}
    />
    {/* The Tennis Plan shop (VITE_SHOP_V1): not routes at all with the flag off. Paths are in
        features/shop/shopPaths.ts. /shop and /shop/orders are static, so they win over
        /:vendorSlug whatever the order. Home and racket pages are public (shareable links);
        orders need sign-in. */}
    {isShopV1Enabled() ? (
      <>
        <Route path="/shop" element={<ShopHomePage />} />
        <Route path="/shop/p/:slug" element={<ShopProductPage />} />
        <Route
          path="/shop/orders"
          element={(
            <ProtectedRoute>
              <ShopOrdersPage />
            </ProtectedRoute>
          )}
        />
        <Route
          path="/shop/orders/:id"
          element={(
            <ProtectedRoute>
              <ShopOrderPage />
            </ProtectedRoute>
          )}
        />
      </>
    ) : null}
    {/* The restring booking screen (VITE_SHOP_BOOKING_V2; it sends the player back to the
        shop page when the flag is off). Before /:vendorSlug, which would otherwise not match. */}
    <Route path="/:vendorSlug/restring" element={<RestringBookingPage />} />
    {/* A racket the shop sells (VITE_SHOP_RACKETS); it sends the player to the shop page when
        the flag is off. */}
    {/* With the Tennis Plan shop on, rackets are bought there (strung, ttp-api #529). */}
    <Route path="/:vendorSlug/rackets/:modelKey" element={isShopV1Enabled() ? <Navigate to="/shop" replace /> : <RacketDetailPage />} />
    <Route
      path="/:vendorSlug"
      element={isVendorPageEnabled() ? <VendorPublicPage /> : <RestringingPlayerFlow />}
    />
    {/* Deprecated: the post-questionnaire "Your matches" experience now lives in FindCoaches
        matched-mode. Redirect any lingering links into it. */}
    <Route
      path="/coach-match/recommendations"
      element={<Navigate to="/find-coaches" replace />}
    />
    <Route
      path="/credits"
      element={(
        <ProtectedRoute>
          <CreditsPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/notifications"
      element={(
        <ProtectedRoute>
          <NotificationsPage />
        </ProtectedRoute>
      )}
    />
    {/* Points at The Tennis Garage (VITE_HOME_POINTS). Declared, so /points never falls
        through to /:vendorSlug. PointsPage sends the player home when the flag is off. */}
    <Route
      path="/points"
      element={(
        <ProtectedRoute>
          <PointsPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/find-players"
      element={<FindPlayersPage />}
    />
    <Route
      path="/players/:id"
      element={<PlayerProfilePage />}
    />
    {/* A player's shareable profile link. The public URL is /p/:slug (a real path, so
        link previews work); netlify/edge-functions/share.js serves the preview and
        forwards here. */}
    <Route
      path="/p/:slug"
      element={<PublicProfilePage />}
    />
    <Route
      path="/coaches/:id"
      element={<CoachProfilePage />}
    />
    <Route path="/tips" element={<TipsPage />} />
    <Route path="/tips/:slug" element={<TipPage />} />
    <Route
      path="/coaches/:id/book"
      element={<CoachProfilePage bookMode />}
    />
    <Route
      path="/coaches/:id/purchase"
      element={<PurchaseLessonPackagePage />}
    />
    <Route
      path="/group-lessons"
      element={isLessonsV2Enabled() ? <LessonsPage variant="play" /> : <GroupLessonsPage />}
    />
    <Route
      path="/lessons"
      element={isLessonsV2Enabled() ? <LessonsPage variant="standalone" /> : <Navigate to="/group-lessons" replace />}
    />
    <Route
      path="/lessons/classes/:id"
      element={<LessonClassRoute />}
    />
    <Route
      path="/lessons/classes/:id/booked"
      element={isLessonsV2Enabled() ? <ProtectedRoute><LessonConfirmationPage /></ProtectedRoute> : <Navigate to="/lessons" replace />}
    />
    <Route
      path="/group-lessons/:id"
      element={<GroupLessonDetailsPage />}
    />
    <Route
      path="/lessons/:id"
      element={<GroupLessonDetailsPage />}
    />
    <Route
      path="/lessons/external/:externalLessonId"
      element={(
        <ProtectedRoute>
          <GroupLessonsPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/player/externallesson/:externallessonid"
      element={(
        <ProtectedRoute>
          <GroupLessonsPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/player/lesson/:id"
      element={<PlayerLessonDetailsPage />}
    />
    {/* With My Week on, Schedule's address forwards to My Week, so the links to it keep
        working. My Week's "Past" link opens the schedule on its Past tab. */}
    <Route
      path={SCHEDULE_PATH}
      element={isMyWeekEnabled() ? <Navigate to={MY_WEEK_PATH} replace /> : (
        <ProtectedRoute>
          <PlayerCalendar />
        </ProtectedRoute>
      )}
    />
    <Route
      path={MY_WEEK_PATH}
      element={isMyWeekEnabled() ? (
        <ProtectedRoute>
          <MyWeekPage />
        </ProtectedRoute>
      ) : <Navigate to={SCHEDULE_PATH} replace />}
    />
    <Route
      path={`${MY_WEEK_PATH}/past`}
      element={isMyWeekEnabled() ? (
        <ProtectedRoute>
          <PlayerCalendar initialSegment="past" />
        </ProtectedRoute>
      ) : <Navigate to={SCHEDULE_PATH} replace />}
    />
    <Route
      path={PLAY_PATH}
      element={isPlaySectionsEnabled() ? (
        // Home v2: Play is four sections, each its own page; /play?section=… lands on one.
        <PlaySectionRedirect />
      ) : isMyWeekEnabled() ? (
        <ProtectedRoute>
          <PlayPage />
        </ProtectedRoute>
      ) : <Navigate to="/" replace />}
    />
    <Route
      path="/settings/profile"
      element={(
        <ProtectedRoute>
          <AccountProfilePage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/settings/match-profile"
      element={(
        <ProtectedRoute>
          <PlayerMatchProfilePage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/settings/availability"
      element={isHomeV2Enabled() ? (
        <ProtectedRoute>
          <AvailabilityPage />
        </ProtectedRoute>
      ) : <Navigate to="/settings/match-profile" replace />}
    />
    <Route
      path="/settings/match-profile/edit"
      element={(
        <ProtectedRoute>
          <PlayerMatchProfileEditPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/match-profile"
      element={(
        <ProtectedRoute>
          <PlayerMatchProfilePage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/match-profile/edit"
      element={(
        <ProtectedRoute>
          <PlayerMatchProfileEditPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/settings/payment-methods"
      element={(
        <ProtectedRoute>
          <PaymentMethodsPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/settings/blocked-users"
      element={(
        <ProtectedRoute>
          <BlockedUsersPage />
        </ProtectedRoute>
      )}
    />
    <Route
      path="/booking/confirm"
      element={(
        <ProtectedRoute>
          <BookingConfirmationPage />
        </ProtectedRoute>
      )}
    />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

const ScrollToTop = () => {
  const location = useLocation();
  // Opening or closing a tip over a page isn't a new page: no jump to the top.
  const scrollResetKey = getScrollResetKey(tipOverlayBackground(location) ?? location);
  const previousScrollResetKey = useRef(scrollResetKey);

  useEffect(() => {
    if (previousScrollResetKey.current === scrollResetKey) return;
    previousScrollResetKey.current = scrollResetKey;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [scrollResetKey]);

  return null;
};

const LocationPermissionGate = () => {
  const { isAuthenticated } = useAuth();
  const hasCheckedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      hasCheckedRef.current = false;
      return;
    }
    if (hasCheckedRef.current) return;
    hasCheckedRef.current = true;

    const openLocationPicker = () => {
      window.setTimeout(requestLocationPicker, 0);
    };

    if (!navigator.geolocation || !navigator.permissions?.query) {
      if (shouldPromptForLocationAfterLogin({ hasSavedLocation: hasStoredLocation(), permission: "unavailable" })) {
        openLocationPicker();
      }
      return;
    }

    let active = true;
    navigator.permissions
      .query({ name: "geolocation" })
      .then(({ state }) => {
        if (
          active &&
          shouldPromptForLocationAfterLogin({ hasSavedLocation: hasStoredLocation(), permission: state })
        ) {
          openLocationPicker();
        }
      })
      .catch(() => {
        if (
          active &&
          shouldPromptForLocationAfterLogin({ hasSavedLocation: hasStoredLocation(), permission: "unavailable" })
        ) {
          openLocationPicker();
        }
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  return null;
};

// The header on those pages links into the hash routes. Once the player
// navigates anywhere (even to "#/" again), hand over to the app's routes and
// drop the direct path from the URL so a refresh stays where they went.
const DirectPageOrRoutes = () => {
  const location = useLocation();
  const [directPage] = useState(() => (typeof window === "undefined" ? null : readDirectPage(window.location)));
  const [initialKey] = useState(location.key);
  const leftDirectPage = Boolean(directPage) && location.key !== initialKey;

  useEffect(() => {
    if (!leftDirectPage || window.location.pathname === "/") return;
    window.history.replaceState(window.history.state, "", `/${window.location.hash}`);
  }, [leftDirectPage, location.key]);

  if (!directPage || leftDirectPage) return <AppRoutes />;
  if (directPage.payToken) return <PayLinkCheckoutPage token={directPage.payToken} />;
  if (directPage.booking) return <RestringBookingPage vendorSlug={directPage.vendorSlug} />;
  return isVendorPageEnabled()
    ? <VendorPublicPage vendorSlug={directPage.vendorSlug} />
    : <RestringingPlayerFlow vendorSlug={directPage.vendorSlug} />;
};

// Credits whoever's /p/:slug profile link brought a new player here, once they have an
// account. Mounted once for the whole app so it runs wherever they land after signing up.
const ProfileReferralReporter = () => {
  const { isAuthenticated } = useAuth();
  useReportProfileReferral(isAuthenticated);
  return null;
};

function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <ScrollToTop />
        {/* The New match sheet (VITE_CREATE_V2), opened from the + button and AppNav. */}
        {isCreateV2Enabled() ? <NewMatchSheetRoot /> : null}
        {/* "Invite players" for a posted match, opened from its page and Match posted. */}
        <InviteSheetRoot />
        {/* "Who do you want to play?": the + sheet's League match. */}
        <LeagueOpponentSheetRoot />
        <AuthDrawerProvider>
          <LocationPermissionGate />
          <ProfileReferralReporter />
          {/* One-time "Keep getting texts?" on Home for players who never answered. */}
          <TextsPrompt />
          <div className="app-shell">
            <DirectPageOrRoutes />
          </div>
        </AuthDrawerProvider>
      </HashRouter>
    </AuthProvider>
  );
}

export default App;
