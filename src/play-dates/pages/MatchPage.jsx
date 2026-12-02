import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, LogIn, Share } from "lucide-react";

import { useQuery, useQueryClient } from "../utils/react-query-shim";
import MatchDetailsModal from "../components/MatchDetailsModal.jsx";
import { getMatch } from "../services/matches";
import { takeFlashToast } from "../utils/flashToast";
import { ARCHIVE_FILTER_VALUE, isMatchArchivedError } from "../utils/archive";
import { useAuth } from "../../context/AuthContext";
import MainLayout from "../../components/MainLayout";
import { MatchMoreMenu } from "../../features/matchDetails/MatchMoreMenu";
import { hasInAppHistory } from "../../utils/backNavigation";
import { isAppleMobileBrowser } from "../../utils/homeScreenApp";
import { INVITE_SHEET_DONE_EVENT, openInviteSheet } from "../../features/inviteSheet/openInviteSheet";

const readStoredObject = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const buildMatchesUser = (authUser) => {
  const personalDetails = readStoredObject("playerPersonalDetails");
  const loginResponse = readStoredObject("authLoginResponse");
  const storedUser = readStoredObject("user");
  const profile =
    storedUser?.profile ||
    authUser ||
    personalDetails ||
    loginResponse?.profile ||
    loginResponse?.user ||
    storedUser ||
    {};

  return {
    ...storedUser,
    ...profile,
    id: profile?.id ?? storedUser?.id ?? loginResponse?.user_id ?? loginResponse?.id ?? null,
    type: profile?.user_type ?? storedUser?.type ?? loginResponse?.user_type ?? 2,
    name:
      profile?.name ||
      profile?.full_name ||
      profile?.fullName ||
      storedUser?.name ||
      loginResponse?.full_name ||
      profile?.email ||
      "Player",
    email: profile?.email || storedUser?.email || loginResponse?.email || "",
    phone: profile?.phone || profile?.mobile || storedUser?.phone || loginResponse?.phone || "",
    skillLevel:
      profile?.skillLevel ||
      profile?.skill_level ||
      profile?.usta_rating ||
      storedUser?.skillLevel ||
      loginResponse?.skillLevel ||
      "",
    profile,
  };
};

const formatDateTime = (date) =>
  date.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const MatchPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  // In Safari or Chrome on an iPhone, a player signed in on the home-screen app is signed
  // out here: links never open in that app. Say so, so the sign-in doesn't look like a bug.
  const onAppleMobileBrowser = useMemo(() => isAppleMobileBrowser(), []);
  const [matchData, setMatchData] = useState(null);
  // The modal produces a message for every refusal — full match, invite-only,
  // archived, a 403 from the API. This was `() => {}`, so all of them were
  // discarded and a refused tap looked like a dead button.
  const [toast, setToast] = useState(null);
  const currentUser = useMemo(() => buildMatchesUser(user), [user]);

  const fetchMatchDetails = useCallback(async (matchId, options = {}) => {
    if (!matchId) return null;
    const requestFilter = options.includeArchived ? { filter: ARCHIVE_FILTER_VALUE } : {};
    try {
      return await getMatch(matchId, requestFilter);
    } catch (error) {
      if (!options.includeArchived && isMatchArchivedError(error)) {
        return getMatch(matchId, { filter: ARCHIVE_FILTER_VALUE });
      }
      throw error;
    }
  }, []);

  const matchQuery = useQuery({
    queryKey: ["play-dates-match-page", id],
    enabled: Boolean(id),
    retry: false,
    queryFn: async () => fetchMatchDetails(id),
  });

  useEffect(() => {
    if (matchQuery.data) {
      setMatchData(matchQuery.data);
    }
  }, [matchQuery.data]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem("user", JSON.stringify(currentUser));
    } catch {
      // ignore storage errors
    }
  }, [currentUser]);

  const handleReloadMatch = useCallback(
    async (matchId = id, options = {}) => {
      const refreshed = await fetchMatchDetails(matchId, options);
      if (refreshed) {
        setMatchData(refreshed);
        queryClient.setQueryData(["play-dates-match-page", String(matchId)], refreshed);
      }
      return refreshed;
    },
    [fetchMatchDetails, id, queryClient],
  );

  // Back: where they came from in the app (Home, Play, a notification...); a page opened from a
  // shared link has nowhere in the app to go back to, so it goes to Play.
  const handleClose = useCallback(() => {
    if (hasInAppHistory()) {
      navigate(-1);
      return;
    }
    const from = location.state?.from;
    if (from && typeof from === "string") {
      navigate(from, { replace: true });
      return;
    }
    navigate("/play", { replace: true });
  }, [location.state, navigate]);

  const showToast = useCallback((message, tone = "info") => {
    const text = typeof message === "string" ? message.trim() : "";
    if (!text) return;
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Back from "Invite players": say how many went out, and reload so they show as invited.
  useEffect(() => {
    const message = takeFlashToast(id);
    if (!message) return;
    showToast(message);
    handleReloadMatch(id).catch(() => {});
  }, [handleReloadMatch, id, showToast]);

  const handleRequireSignIn = useCallback(() => {
    navigate("/login", { state: { from: location } });
  }, [location, navigate]);

  const handleManageInvites = useCallback(
    (matchId) => {
      if (!matchId) return;
      openInviteSheet(matchId);
    },
    [],
  );

  // "Invite players" sent invites or added someone: say so, and reload so they show.
  useEffect(() => {
    const onDone = (event) => {
      const done = event.detail;
      if (!done || String(done.matchId) !== String(id)) return;
      if (done.message) showToast(done.message);
      handleReloadMatch(id).catch(() => {});
    };
    window.addEventListener(INVITE_SHEET_DONE_EVENT, onDone);
    return () => window.removeEventListener(INVITE_SHEET_DONE_EVENT, onDone);
  }, [handleReloadMatch, id, showToast]);

  const handleMatchRefresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["play-dates-match-page", id] });
  }, [id, queryClient]);

  // The match's share link and words, from the details below once there is one (open matches).
  const [share, setShare] = useState(null);
  const handleShare = useCallback(async () => {
    if (!share) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: share.title, text: share.text, url: share.url });
        return;
      }
      await navigator.clipboard.writeText(share.url);
      showToast("Share link copied!");
    } catch (error) {
      // Closing the share sheet isn't an error worth showing.
      if (error?.name !== "AbortError") showToast("We couldn't share the link", "error");
    }
  }, [share, showToast]);

  // The host's Edit and Cancel, from the details below while the match can still change.
  const [hostActions, setHostActions] = useState(null);

  // On a phone: back arrow, "Match details", Share and the host's "•••"; no New match, bell or
  // avatar here.
  const withChrome = (content) => (
    <MainLayout
      mobileChrome="default"
      showDesktopNav
      onMobileBack={handleClose}
      mobileCenter={<span className="text-base font-bold text-slate-900">Match details</span>}
      mobileRight={
        share || hostActions ? (
          <>
            {share ? (
              <button
                type="button"
                onClick={handleShare}
                aria-label="Share match"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100"
              >
                <Share className="h-5 w-5" aria-hidden />
              </button>
            ) : null}
            {hostActions ? <MatchMoreMenu onEdit={hostActions.edit} onCancel={hostActions.cancel} /> : null}
          </>
        ) : null
      }
      hideMobileNewMatch
      hideMobileNotifications
      hideMobileUser
      hideMobileLocation
      pageClassName="match-details-page"
    >
      {content}
    </MainLayout>
  );

  if (matchQuery.isLoading && !matchData) {
    return withChrome(
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-sm font-semibold text-slate-600 shadow-sm">
          Loading match details...
        </div>
      </div>,
    );
  }

  if (matchQuery.isError && !matchData) {
    return withChrome(
      <div className="flex min-h-[60vh] items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3 text-slate-900">
            <AlertCircle className="mt-0.5 h-5 w-5 text-rose-500" />
            <div className="space-y-2">
              <h1 className="text-lg font-bold">Unable to load this match</h1>
              <p className="text-sm font-medium text-slate-600">
                {matchQuery.error?.message || "The match may have been removed or is temporarily unavailable."}
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => matchQuery.refetch()}
              className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-700"
            >
              Retry
            </button>
            <Link
              to="/matches"
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Back to matches
            </Link>
          </div>
        </div>
      </div>,
    );
  }

  return withChrome(
    <div className="min-h-screen">
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-md rounded-xl px-4 py-3 text-sm font-semibold shadow-lg"
          style={{
            background: toast.tone === "error" ? "#FEF2F2" : "#FFFFFF",
            color: toast.tone === "error" ? "#B42318" : "#1F2937",
            border: `1px solid ${toast.tone === "error" ? "#FDA29B" : "#E4E7EC"}`,
          }}
        >
          {toast.text}
        </div>
      ) : null}
      {/* In the match page's own column (MatchDetailsModal's page layout), above it. */}
      {!authLoading && !isAuthenticated && matchData?.match ? (
        <div className="mx-auto w-full max-w-[1120px] px-4 pt-4 sm:px-6 sm:pt-6">
          <section
            aria-labelledby="match-signed-out-title"
            className="flex flex-col gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <h2 id="match-signed-out-title" className="text-[15px] font-bold text-slate-900">
                You&apos;re signed out in this browser
              </h2>
              <p className="mt-1 text-sm text-slate-600">Sign in to join this match or message the players.</p>
              {onAppleMobileBrowser ? (
                <p className="mt-1 text-[13px] leading-snug text-slate-500">
                  Use The Tennis Plan from your home screen? Links open here, in your browser, which keeps its own
                  sign-in. Sign in once and it&apos;ll remember you, or open the app and find the match under Matches.
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={handleRequireSignIn}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-br from-[#8b5cf6] to-[#7c3aed] px-[18px] text-[15px] font-bold text-white"
            >
              <LogIn size={16} strokeWidth={2.2} aria-hidden="true" />
              Sign in
            </button>
          </section>
        </div>
      ) : null}
      <MatchDetailsModal
        isOpen={Boolean(matchData?.match)}
        matchData={matchData}
        currentUser={currentUser}
        onClose={handleClose}
        onRequireSignIn={handleRequireSignIn}
        onMatchRefresh={handleMatchRefresh}
        onReloadMatch={handleReloadMatch}
        onUpdateMatch={setMatchData}
        onToast={showToast}
        formatDateTime={formatDateTime}
        onManageInvites={handleManageInvites}
        openSuggestTime={Boolean(location.state?.suggestTime)}
        onShareAvailable={setShare}
        onHostActions={setHostActions}
        focusPlayers={location.state?.focus === "players"}
        layout="page"
      />
    </div>,
  );
};

export default MatchPage;
