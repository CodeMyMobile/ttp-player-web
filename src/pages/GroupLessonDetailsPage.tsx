import { useCallback, useEffect, useMemo, useState } from "react";
import { getGroupLessonWaitlistState, runGroupLessonWaitlistAction } from "../utils/groupLessonWaitlist";
import { GroupLessonWaitlistStatus } from "../components/GroupLessonWaitlistStatus";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  ChevronDown,
  Clock,
  MapPin,
  Share2,
  Users,
  MessageCircle,
} from "lucide-react";
import moment from "moment";

import {
  fetchUpcomingGroupLessons,
  fetchUpcomingGroupLessonById,
  holdsGroupSpot,
  isActiveGroupLessonBookingStatus,
  isLessonNotFullError,
  joinGroupLessonWaitlist,
  leaveGroupLessonWaitlist,
  mapUpcomingGroupLesson,
  mapUpcomingGroupLessonsResponse,
  resolveBookingState,
  type GroupLesson,
} from "../api/groupLessons";
import { fetchCoachProfile, type CoachProfileRecord } from "../api/coachProfile";
import { updatePlayerLesson } from "../api/player";
import {
  consumePackageCredits,
  fetchCoachPackages,
  fetchPackageCredits,
  getPackageCreditsRemaining,
  purchaseCoachPackage,
  type CoachPackage,
  type PackagePurchase,
} from "../api/playerPackages";
import { getPlayerStripePaymentMethods, type PlayerStripePaymentMethod } from "../api/playerStripe";
import { Avatar } from "../components/Avatar";
import MainLayout from "../components/MainLayout";
import { colors, typography } from "../lib/theme";
import { useAuth } from "../context/AuthContext";
import { getStoredAuthToken } from "../services/authToken";
import { DEFAULT_POSITION, getStoredLocation } from "../utils/userLocation";
import { calculatePackagePricing, packageAllowsLessonCreditType } from "../utils/lessonPricing";
import { buildGroupLessonShareUrl } from "../utils/shareLinks";
import { hoursUntilFloating } from "../utils/floatingTime";
import { buildVisibleGroupLessonParticipantRows } from "../utils/groupLessonVisibleParticipants";
import { buildGroupLessonCreditConsumeParams } from "../utils/groupLessonCreditBooking";
import { getLessonAvailabilityErrorMessage } from "../utils/lessonAvailabilityError";
import { bookGroupLessonWithCard, fetchPublicLessonById } from "../api/playerLessons";
import { patchPlayerPersonalDetails } from "../api/playerProfile";
import { levelRequirementOf } from "../utils/groupLessonLevelRequirement";
import { LevelRequirementNotice } from "../components/group-lessons/LevelRequirementNotice";
import { CodeOfConductModal } from "../components/group-lessons/CodeOfConductModal";
import { CONDUCT_AGREEMENT_PREFIX, cancellationPolicyFor } from "../content/bookingPolicy";
import { LevelCheckDrawer } from "../components/group-lessons/LevelCheckDrawer";

import "./GroupLessonDetailsPage.css";

const parseTimeToMinutes = (timeLabel: string) => {
  const match = timeLabel.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) {
    return null;
  }

  const [, hourPart, minutePart, periodRaw] = match;
  let hours = Number.parseInt(hourPart, 10);
  const minutes = Number.parseInt(minutePart, 10);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null;
  }

  const period = periodRaw.toUpperCase();
  hours %= 12;
  if (period === "PM") {
    hours += 12;
  }

  return hours * 60 + minutes;
};

const formatMinutesToTimeLabel = (totalMinutes: number) => {
  const minutesNormalized = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hours24 = Math.floor(minutesNormalized / 60);
  const minutes = minutesNormalized % 60;
  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${minutes.toString().padStart(2, "0")} ${period}`;
};

const buildTimeRangeLabel = (startLabel: string, durationMinutes: number) => {
  const startMinutes = parseTimeToMinutes(startLabel);
  if (startMinutes == null) {
    return startLabel;
  }

  const endMinutes = startMinutes + durationMinutes;
  return `${formatMinutesToTimeLabel(startMinutes)} – ${formatMinutesToTimeLabel(endMinutes)}`;
};

const formatLevel = (level: number | null) =>
  level == null ? "All levels" : `NTRP ${level.toFixed(1)}`;

const parseMoney = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const formatMoney = (value: unknown) => {
  const amount = parseMoney(value);
  if (amount == null) return "--";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
};

const formatPackageLessonTypes = (types?: string[]) => {
  if (!Array.isArray(types) || types.length === 0) return "All lesson types";
  return types
    .map((type) => type.replace(/_/g, " "))
    .map((type) => type.charAt(0).toUpperCase() + type.slice(1))
    .join(", ");
};

const formatPackageValidity = (months?: number | null) => {
  if (!months || months <= 0) return "No expiry listed";
  return `Valid ${months} month${months === 1 ? "" : "s"}`;
};

const extractPaymentMethods = (payload: PlayerStripePaymentMethod[] | Record<string, unknown> | null | undefined) => {
  if (!payload) return [] as PlayerStripePaymentMethod[];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.payment_methods)) return payload.payment_methods as PlayerStripePaymentMethod[];
  if (Array.isArray(payload.data)) return payload.data as PlayerStripePaymentMethod[];
  if (Array.isArray(payload.results)) return payload.results as PlayerStripePaymentMethod[];
  return [];
};

const buildInitials = (name: string) => {
  const trimmed = name.trim();
  if (!trimmed) {
    return "";
  }
  const parts = trimmed.split(/\s+/).slice(0, 2);
  return parts
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
};

const isGenericCoachName = (value?: string | null) => {
  if (!value) {
    return true;
  }
  return value.trim().toLowerCase() === "coach";
};

const getCoachProfileName = (profile: CoachProfileRecord | null) => {
  if (!profile) return null;
  const record = profile as CoachProfileRecord & {
    full_name?: string;
    name?: string;
  };
  const value = record.fullName ?? record.full_name ?? record.name;
  return typeof value === "string" && value.trim() ? value.trim() : null;
};

const getCoachProfileAvatarUrl = (profile: CoachProfileRecord | null) => {
  if (!profile) return null;
  const record = profile as CoachProfileRecord & {
    profile_picture?: string;
    avatarUrl?: string;
  };
  const value = record.profilePicture ?? record.profile_picture ?? record.avatarUrl;
  return typeof value === "string" && value.trim() ? value.trim() : null;
};

const getErrorMessage = getLessonAvailabilityErrorMessage;

const formatParticipantStatus = (
  status?: number | string | null,
  paymentStatus?: number | string | null,
  paymentMethod?: string | null,
) => resolveBookingState({ status, paymentStatus, paymentMethod }).label;

type CancelFlowState = "closed" | "confirm" | "success";

type GroupLessonsStateSnapshot = {
  coachFilter: string;
  levelFilter: string;
  formatFilter: string;
  selectedRadius: string;
  searchTerm: string;
  dateFilter:
    | { type: "all" }
    | { type: "day"; iso: string }
    | { type: "range"; start: string; end: string };
  rangeStartValue: string;
  rangeEndValue: string;
  useLocationFilter: boolean;
  sortBy: "soonest" | "price-low" | "price-high";
  locationFilter: {
    label: string;
    latitude: number;
    longitude: number;
    isCurrentLocation?: boolean;
  } | null;
  locationSearchTerm: string;
};

type GroupLessonDetailsRouteState = {
  groupLessonsState?: GroupLessonsStateSnapshot;
};

const GroupLessonDetailsPage = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [lesson, setLesson] = useState<GroupLesson | null>(null);
  const [coachProfile, setCoachProfile] = useState<CoachProfileRecord | null>(null);
  const [relatedLessons, setRelatedLessons] = useState<GroupLesson[]>([]);
  const [cancelFlowState, setCancelFlowState] = useState<CancelFlowState>("closed");
  const [cancelInFlight, setCancelInFlight] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSuccessMessage, setCancelSuccessMessage] = useState<string | null>(null);
  const [credits, setCredits] = useState<PackagePurchase[]>([]);
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [creditsError, setCreditsError] = useState<string | null>(null);
  const [packages, setPackages] = useState<CoachPackage[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PlayerStripePaymentMethod[]>([]);
  const [paymentMethodsLoading, setPaymentMethodsLoading] = useState(false);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<string | null>(null);
  const [paymentChoice, setPaymentChoice] = useState<"credits" | "apple-pay" | "card" | "pay-on-court">("card");
  const [creditsPackageOpen, setCreditsPackageOpen] = useState(false);
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [selectedCreditId, setSelectedCreditId] = useState<string | null>(null);
  const [packagePurchaseError, setPackagePurchaseError] = useState<string | null>(null);
  const [waitlistMessage, setWaitlistMessage] = useState<string | null>(null);
  const [bookingWithCredits, setBookingWithCredits] = useState(false);
  const [conductOpen, setConductOpen] = useState(false);
  const [levelCheckOpen, setLevelCheckOpen] = useState(false);
  const [bookingPayOnCourt, setBookingPayOnCourt] = useState(false);
  const [purchasingPackage, setPurchasingPackage] = useState(false);
  const [pendingCreditConfirm, setPendingCreditConfirm] = useState<{ lessonId: number | string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const routeState = (location.state as GroupLessonDetailsRouteState | null | undefined) ?? null;
  const groupLessonsReturnState = routeState?.groupLessonsState ?? null;
  const authToken =
    user?.session?.access_token ??
    user?.access_token ??
    user?.token ??
    getStoredAuthToken({ preferScheme: "Token" }) ??
    getStoredAuthToken({ preferScheme: "token" });
  const isSignedIn = Boolean(authToken);
  // `from` must be the location object: the login redirects read from.pathname / from.search, and
  // on a string `from.search` is String.prototype.search, which crashed the router after signing in.
  const promptSignIn = useCallback(() => {
    navigate("/login", { state: { from: location } });
  }, [location, navigate]);
  const goBackToGroupLessons = useCallback(() => {
    if (!isSignedIn) {
      navigate("/");
      return;
    }
    navigate("/group-lessons", {
      state: groupLessonsReturnState ? { groupLessonsState: groupLessonsReturnState } : undefined,
    });
  }, [groupLessonsReturnState, isSignedIn, navigate]);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const loadLesson = async () => {
      if (!id) {
        setIsLoading(false);
        return;
      }
      const token = authToken;

      setIsLoading(true);
      setLoadError(null);

      try {
        try {
          const response = token
            ? await fetchUpcomingGroupLessonById({
                token,
                lessonId: id,
                signal: controller.signal,
              })
            : await fetchPublicLessonById({
                lessonId: id,
                signal: controller.signal,
              });

          if (cancelled) return;

          setLesson(response.lesson ? mapUpcomingGroupLesson(response.lesson) : null);
        } catch (error) {
          if (cancelled) return;
          if (!token) {
            throw error;
          }
          if ((error as { status?: number }).status === 401) {
            throw error;
          }
          const position = getStoredLocation() ?? DEFAULT_POSITION;
          const fallbackResponse = await fetchUpcomingGroupLessons({
            token,
            perPage: 50,
            page: 1,
            position,
            signal: controller.signal,
          });

          if (cancelled) return;

          const mapped = mapUpcomingGroupLessonsResponse(fallbackResponse);
          const found = mapped.lessons.find((item) => item.id === String(id));
          setLesson(found ?? null);
        }
      } catch (error) {
        if (cancelled) return;
        setLoadError(error instanceof Error ? error.message : "Unable to load lesson.");
        setLesson(null);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadLesson();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authToken, id]);

  useEffect(() => {
    if (!lesson) {
      setRelatedLessons([]);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const loadRelatedLessons = async () => {
      const token = getStoredAuthToken({ preferScheme: "token" });
      if (!token) {
        setRelatedLessons([]);
        return;
      }

      try {
        const response = await fetchUpcomingGroupLessons({
          token,
          perPage: 50,
          page: 1,
          position: getStoredLocation() ?? DEFAULT_POSITION,
          signal: controller.signal,
        });

        if (cancelled) return;

        const mapped = mapUpcomingGroupLessonsResponse(response).lessons
          .filter(
            (candidate) =>
              candidate.id !== lesson.id &&
              candidate.title === lesson.title &&
              candidate.coachId === lesson.coachId,
          )
          .sort((left, right) => {
            const leftTime = left.startDateTime ? new Date(left.startDateTime).getTime() : Number.MAX_SAFE_INTEGER;
            const rightTime = right.startDateTime ? new Date(right.startDateTime).getTime() : Number.MAX_SAFE_INTEGER;
            return leftTime - rightTime;
          })
          .slice(0, 3);

        setRelatedLessons(mapped);
      } catch {
        if (!cancelled) {
          setRelatedLessons([]);
        }
      }
    };

    void loadRelatedLessons();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [lesson]);

  useEffect(() => {
    const controller = new AbortController();

    if (!lesson?.coachId) {
      setCoachProfile(null);
      return () => controller.abort();
    }

    const token =
      user?.session?.access_token ??
      user?.access_token ??
      user?.token ??
      getStoredAuthToken({ preferScheme: "Token" }) ??
      getStoredAuthToken({ preferScheme: "token" });

    if (!token) {
      setCoachProfile(null);
      return () => controller.abort();
    }

    fetchCoachProfile(lesson.coachId, {
      token,
      signal: controller.signal,
    })
      .then((profile) => {
        if (controller.signal.aborted) return;
        setCoachProfile(profile ?? null);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setCoachProfile(null);
      });

    return () => controller.abort();
  }, [lesson?.coachId, user]);

  useEffect(() => {
    setCancelFlowState("closed");
    setCancelInFlight(false);
    setCancelError(null);
    setCancelSuccessMessage(null);
  }, [lesson?.id]);

  const refreshLesson = useCallback(async () => {
    if (!lesson?.id || !authToken) return;
    const response = await fetchUpcomingGroupLessonById({
      token: authToken,
      lessonId: lesson.id,
    });
    setLesson(mapUpcomingGroupLesson(response.lesson));
  }, [authToken, lesson?.id]);

  useEffect(() => {
    const controller = new AbortController();
    if (!lesson?.coachId || !authToken) {
      setCredits([]);
      setPackages([]);
      setPaymentMethods([]);
      return () => controller.abort();
    }

    setCreditsLoading(true);
    setCreditsError(null);
    fetchPackageCredits({
      token: authToken,
      coachId: lesson.coachId,
      includeExpired: false,
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        const groupCredits = (response.purchases ?? []).filter((purchase) => {
          const remaining = getPackageCreditsRemaining(purchase);
          if (remaining <= 0) return false;
          return packageAllowsLessonCreditType(purchase.lesson_types_allowed, "group");
        });
        setCredits(groupCredits);
        setSelectedCreditId(groupCredits[0]?.id != null ? String(groupCredits[0].id) : null);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setCredits([]);
        setCreditsError(error instanceof Error ? error.message : "Unable to load credits.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setCreditsLoading(false);
      });

    setPackagesLoading(true);
    setPackagesError(null);
    fetchCoachPackages({
      token: authToken,
      coachId: lesson.coachId,
      signal: controller.signal,
    })
      .then((response) => {
        if (controller.signal.aborted) return;
        setPackages((response.packages ?? []).filter((pkg) => pkg.is_active !== false));
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setPackages([]);
        setPackagesError(error instanceof Error ? error.message : "Unable to load packages.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setPackagesLoading(false);
      });

    setPaymentMethodsLoading(true);
    getPlayerStripePaymentMethods(authToken)
      .then((payload) => {
        if (controller.signal.aborted) return;
        const methods = extractPaymentMethods(payload as Record<string, unknown>);
        setPaymentMethods(methods);
        setSelectedPaymentMethodId((current) => {
          if (current && methods.some((method) => method.id === current)) return current;
          const defaultMethod =
            methods.find((method) => method.is_default || method.default || method.default_for_currency) ??
            methods[0];
          return defaultMethod?.id ?? null;
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setPaymentMethods([]);
        setSelectedPaymentMethodId(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setPaymentMethodsLoading(false);
      });

    return () => controller.abort();
  }, [authToken, lesson?.coachId]);

  const themeVars = useMemo(
    () => ({
      "--fc-color-bg": colors.pageBackground,
      "--fc-color-surface": colors.surface,
      "--fc-color-border": colors.border,
      "--fc-color-text-primary": colors.primaryText,
      "--fc-color-text-secondary": colors.secondaryText,
      "--fc-color-text-muted": colors.mutedText,
      "--fc-color-accent": colors.accentPurple,
      "--fc-color-accent-light": colors.accentPurpleLight,
      "--fc-color-accent-border": colors.accentPurpleBorder,
      "--fc-font-family": typography.fontFamily,
    }),
    [],
  );

  const currentUserIdentity = useMemo(() => {
    const record = user as Record<string, unknown> | null;
    const sessionRecord = record?.session as Record<string, unknown> | undefined;
    let storedUserId: string | undefined;
    let storedEmail: string | undefined;
    let storedPhone: string | undefined;
    if (typeof window !== "undefined") {
      try {
        const loginRaw = localStorage.getItem("authLoginResponse");
        const profileRaw = localStorage.getItem("playerPersonalDetails");
        const login = loginRaw ? JSON.parse(loginRaw) : null;
        const profile = profileRaw ? JSON.parse(profileRaw) : null;
        const storedId =
          login?.user_id ??
          login?.profile?.user_id ??
          profile?.user_id ??
          profile?.id ??
          undefined;
        storedUserId = storedId != null ? String(storedId) : undefined;
        storedEmail =
          (login?.email as string | undefined) ??
          (profile?.email as string | undefined);
        storedPhone =
          (login?.phone as string | undefined) ??
          (profile?.phone as string | undefined);
      } catch {
        storedUserId = undefined;
        storedEmail = undefined;
        storedPhone = undefined;
      }
    }
    const candidate =
      record?.id ??
      record?.user_id ??
      record?.player_id ??
      record?.profile_id ??
      sessionRecord?.user_id ??
      sessionRecord?.id;
    const email =
      (record?.email as string | undefined) ??
      (record?.user_email as string | undefined) ??
      (sessionRecord?.email as string | undefined);
    const phone =
      (record?.phone as string | undefined) ??
      (record?.phone_number as string | undefined) ??
      (sessionRecord?.phone as string | undefined);
    return {
      id: candidate != null ? String(candidate) : storedUserId,
      email: email ? String(email).toLowerCase() : storedEmail?.toLowerCase(),
      phone: phone ? String(phone) : storedPhone ? String(storedPhone) : undefined,
    };
  }, [user]);

  const currentUserBookingStatus = useMemo(() => {
    const groupPlayers = lesson?.groupPlayers ?? [];
    if (!groupPlayers.length) return undefined;
    const playerRecord = groupPlayers.find((player) => {
      if (currentUserIdentity.id && player.playerId != null) {
        if (String(player.playerId) === currentUserIdentity.id) return true;
      }
      if (currentUserIdentity.email && player.email) {
        if (player.email.toLowerCase() === currentUserIdentity.email) return true;
      }
      if (currentUserIdentity.phone && player.phone) {
        if (String(player.phone) === currentUserIdentity.phone) return true;
      }
      return false;
    });
    if (!playerRecord) return undefined;
    return {
      status: playerRecord.status,
      paymentStatus: playerRecord.paymentStatus,
      paymentMethod: playerRecord.paymentMethod,
      participantId: playerRecord.participantId ?? playerRecord.id,
      creditStatus: playerRecord.creditStatus,
      creditPurchaseId: playerRecord.creditPurchaseId,
      paymentSource: playerRecord.paymentSource,
      stripePaymentIntentId: playerRecord.stripePaymentIntentId,
      paidByStripe: playerRecord.paidByStripe,
      paidByCredit: playerRecord.paidByCredit,
    };
  }, [currentUserIdentity, lesson?.groupPlayers]);

  const availableCredits = useMemo(
    () => credits.reduce((sum, credit) => sum + getPackageCreditsRemaining(credit), 0),
    [credits],
  );

  useEffect(() => {
    if (availableCredits > 0 && selectedCreditId) {
      setPaymentChoice("credits");
      return;
    }
    setPaymentChoice((current) => (current === "credits" ? "card" : current));
  }, [availableCredits, selectedCreditId]);

  const coachAllowsPayOnCourt = Boolean(coachProfile?.allow_pay_on_court);

  const packageOptions = useMemo(() => {
    return packages
      .filter((pkg) => {
        if (!pkg.lesson_count || pkg.lesson_count <= 0) return false;
        return packageAllowsLessonCreditType(pkg.lesson_types_allowed, "group");
      })
      .sort((a, b) => a.lesson_count - b.lesson_count);
  }, [packages]);
  const bestValuePackage = packageOptions.reduce<CoachPackage | null>((best, pkg) => {
    const total = parseMoney(pkg.total_price);
    const bestTotal = best ? parseMoney(best.total_price) : null;
    if (total == null) return best;
    if (!best || bestTotal == null) return pkg;
    return total / pkg.lesson_count < bestTotal / best.lesson_count ? pkg : best;
  }, null);
  const selectedPackage =
    packageOptions.find((pkg) => String(pkg.id) === selectedPackageId) ??
    bestValuePackage ??
    packageOptions[0] ??
    null;
  const selectedPackagePricing = selectedPackage ? calculatePackagePricing(selectedPackage.total_price) : null;

  useEffect(() => {
    if (selectedPackageId || packageOptions.length === 0) return;
    const defaultPackage = bestValuePackage ?? packageOptions[0];
    setSelectedPackageId(String(defaultPackage.id));
  }, [bestValuePackage, packageOptions, selectedPackageId]);

  const confirmCreditBooking = useCallback(async (lessonId: number | string) => {
    if (!authToken) throw new Error("Sign in to confirm this lesson.");
    await updatePlayerLesson({
      token: authToken,
      lessonId,
      status: "CONFIRMED",
    });
    setPendingCreditConfirm(null);
    await refreshLesson();
  }, [authToken, refreshLesson]);

  useEffect(() => {
    if (pendingCreditConfirm || !lesson?.id || !currentUserBookingStatus) return;
    if (
      currentUserBookingStatus.creditStatus === "pending" &&
      !isActiveGroupLessonBookingStatus(
        currentUserBookingStatus.status,
        currentUserBookingStatus.paymentStatus,
      )
    ) {
      setPendingCreditConfirm({ lessonId: lesson.id });
    }
  }, [currentUserBookingStatus, lesson?.id, pendingCreditConfirm]);

  const handleRetryCreditConfirm = useCallback(async () => {
    if (!pendingCreditConfirm) return;
    setBookingWithCredits(true);
    setPackagePurchaseError(null);
    try {
      await confirmCreditBooking(pendingCreditConfirm.lessonId);
    } catch (error) {
      setPackagePurchaseError(getErrorMessage(error, "Confirming your spot failed. Please retry."));
    } finally {
      setBookingWithCredits(false);
    }
  }, [confirmCreditBooking, pendingCreditConfirm]);

  const handleBookWithCredits = useCallback(async () => {
    if (!lesson?.id || !lesson.coachId || !authToken || !selectedCreditId) return;
    setBookingWithCredits(true);
    setPackagePurchaseError(null);
    try {
      await consumePackageCredits(buildGroupLessonCreditConsumeParams({
        token: authToken,
        coachId: lesson.coachId,
        lessonId: lesson.id,
        purchaseId: selectedCreditId,
        participantId: currentUserBookingStatus?.participantId,
      }));
      try {
        await confirmCreditBooking(lesson.id);
      } catch (confirmError) {
        setPendingCreditConfirm({ lessonId: lesson.id });
        setPackagePurchaseError(
          getErrorMessage(confirmError, "Your credit was applied, but confirming your spot failed. Please retry."),
        );
      }
    } catch (error) {
      setPackagePurchaseError(getErrorMessage(error, "Unable to apply credits."));
    } finally {
      setBookingWithCredits(false);
    }
  }, [authToken, confirmCreditBooking, currentUserBookingStatus?.participantId, lesson?.coachId, lesson?.id, selectedCreditId]);

  const handleBookPayOnCourt = useCallback(async () => {
    if (!lesson?.id || !authToken) return;
    setBookingPayOnCourt(true);
    setPackagePurchaseError(null);
    try {
      await bookGroupLessonWithCard({
        token: authToken,
        lessonId: lesson.id,
        paymentMethod: "pay_on_court",
      });
      await refreshLesson();
    } catch (error) {
      setPackagePurchaseError(getErrorMessage(error, "Unable to book pay on court."));
    } finally {
      setBookingPayOnCourt(false);
    }
  }, [authToken, lesson?.id, refreshLesson]);

  const handleBuyPackageAndApply = useCallback(async () => {
    if (!lesson?.id || !lesson.coachId || !authToken || !selectedPackage) return;
    setPurchasingPackage(true);
    setPackagePurchaseError(null);
    try {
      const defaultMethod =
        paymentMethods.find((method) => method.id === selectedPaymentMethodId) ??
        paymentMethods.find((method) => method.is_default || method.default || method.default_for_currency) ??
        paymentMethods[0];
      if (!defaultMethod?.id) {
        throw new Error("Add a saved card at checkout before buying credits.");
      }
      const purchaseResponse = await purchaseCoachPackage({
        token: authToken,
        packageId: selectedPackage.id,
        paymentMethodId: defaultMethod.id,
      });
      await consumePackageCredits(buildGroupLessonCreditConsumeParams({
        token: authToken,
        coachId: lesson.coachId,
        lessonId: lesson.id,
        purchaseId: purchaseResponse.purchase?.id,
        participantId: currentUserBookingStatus?.participantId,
      }));
      try {
        await confirmCreditBooking(lesson.id);
      } catch (confirmError) {
        setPendingCreditConfirm({ lessonId: lesson.id });
        setPackagePurchaseError(
          getErrorMessage(confirmError, "Your credit was applied, but confirming your spot failed. Please retry."),
        );
        return;
      }
      if (purchaseResponse.purchase?.id != null) {
        setSelectedCreditId(String(purchaseResponse.purchase.id));
      }
      setCreditsPackageOpen(false);
      const refreshed = await fetchPackageCredits({
        token: authToken,
        coachId: lesson.coachId,
        includeExpired: false,
      });
      const groupCredits = (refreshed.purchases ?? []).filter((purchase) => {
          const remaining = getPackageCreditsRemaining(purchase);
          if (remaining <= 0) return false;
          return packageAllowsLessonCreditType(purchase.lesson_types_allowed, "group");
        });
      setCredits(groupCredits);
      const boughtCredit = groupCredits.find((credit) => String(credit.id) === String(purchaseResponse.purchase?.id));
      setSelectedCreditId(boughtCredit?.id != null ? String(boughtCredit.id) : groupCredits[0]?.id != null ? String(groupCredits[0].id) : null);
      await refreshLesson();
    } catch (error) {
      setPackagePurchaseError(getErrorMessage(error, "Unable to reserve and apply credits."));
    } finally {
      setPurchasingPackage(false);
    }
  }, [authToken, confirmCreditBooking, currentUserBookingStatus?.participantId, lesson?.coachId, lesson?.id, paymentMethods, refreshLesson, selectedPackage, selectedPaymentMethodId]);

  if (isLoading) {
    return (
      <MainLayout mobileChrome="home" desktopChrome="home" showDesktopNav={true} pageClassName="group-lesson-details-page">
        <div className="group-lesson-details" style={themeVars}>
          <div className="group-lesson-details__inner group-lesson-details__inner--empty">
            <div className="group-lesson-details__empty">
              <h1>Loading session…</h1>
              <p>Hang tight while we load the details.</p>
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (loadError || !lesson) {
    return (
      <MainLayout mobileChrome="home" desktopChrome="home" showDesktopNav={true} pageClassName="group-lesson-details-page">
        <div className="group-lesson-details" style={themeVars}>
          <div className="group-lesson-details__inner group-lesson-details__inner--empty">
            <Link
              to="/group-lessons"
              state={groupLessonsReturnState ? { groupLessonsState: groupLessonsReturnState } : undefined}
              className="group-lesson-details__back-link"
            >
              <ArrowLeft aria-hidden /> Back to group lessons
            </Link>
            <div className="group-lesson-details__empty">
              <h1>{loadError ? "We couldn’t load that session" : "We couldn’t find that session"}</h1>
              <p>
                {loadError
                  ? loadError
                  : "The lesson may have been filled or removed. Browse the latest sessions to pick another time."}
              </p>
              {isSignedIn ? (
                <Link
                  to="/group-lessons"
                  state={groupLessonsReturnState ? { groupLessonsState: groupLessonsReturnState } : undefined}
                  className="group-lesson-details__empty-action"
                >
                  Explore group lessons
                </Link>
              ) : (
                <button type="button" className="group-lesson-details__empty-action" onClick={promptSignIn}>
                  Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      </MainLayout>
    );
  }

  const isBooked = holdsGroupSpot(
    currentUserBookingStatus?.status,
    currentUserBookingStatus?.paymentStatus,
    currentUserBookingStatus?.paymentMethod,
    currentUserBookingStatus,
  );
  const currentBookingState = resolveBookingState({
    status: currentUserBookingStatus?.status,
    paymentStatus: currentUserBookingStatus?.paymentStatus,
    paymentMethod: currentUserBookingStatus?.paymentMethod,
  });
  const sourceLesson = lesson.sourceLesson as Record<string, unknown> | undefined;
  const bookedCountRaw = Number(sourceLesson?.booked_count ?? lesson.participants.length);
  const confirmedCount = Number.isFinite(bookedCountRaw) ? bookedCountRaw : lesson.participants.length;
  const participantRows = buildVisibleGroupLessonParticipantRows(lesson).map((participant, index) => ({
    id: String(participant.playerId ?? participant.id ?? `${lesson.id}-${index}`),
    name: "name" in participant && typeof participant.name === "string" ? participant.name : "Player",
    avatarUrl: "avatarUrl" in participant && typeof participant.avatarUrl === "string" ? participant.avatarUrl : undefined,
    paymentStatus: "paymentStatus" in participant ? participant.paymentStatus : undefined,
    status: "status" in participant ? participant.status : undefined,
    paymentMethod: "paymentMethod" in participant ? participant.paymentMethod : undefined,
  }));
  // null: the class has no player limit, so it's never full and there's no count to show.
  const spotsRemaining =
    lesson.availableSpots === null || lesson.spotLimit === null
      ? null
      : Math.max(Math.min(lesson.availableSpots, lesson.spotLimit - confirmedCount), 0);
  const isFull = spotsRemaining === 0;
  const { isWaitlisted, shouldShowStatus, canJoin: canJoinWaitlist } = getGroupLessonWaitlistState(
    lesson, isFull, (hoursUntilFloating(lesson.startDateTime) ?? 0) > 0,
  );
  const timeRange = lesson.startDateTime && lesson.endDateTime
    ? (() => {
        const start = moment.utc(lesson.startDateTime);
        const end = moment.utc(lesson.endDateTime);
        if (start.isValid() && end.isValid()) {
          return `${start.format("h:mm A")} – ${end.format("h:mm A")}`;
        }
        return buildTimeRangeLabel(lesson.startTime, lesson.durationMinutes);
      })()
    : buildTimeRangeLabel(lesson.startTime, lesson.durationMinutes);
  const levelLabel = formatLevel(lesson.level);
  const coachName =
    getCoachProfileName(coachProfile) ??
    (isGenericCoachName(lesson.coachName) ? undefined : lesson.coachName) ??
    "Coach";
  const coachAvatar = getCoachProfileAvatarUrl(coachProfile) ?? lesson.coachAvatarUrl ?? "";
  const dateLabel = lesson.startDateTime
    ? moment.utc(lesson.startDateTime).format("dddd, MMMM D")
    : lesson.date;
  const participantsPreview = participantRows.slice(0, 5);
  const hiddenParticipantsCount = Math.max(participantRows.length - participantsPreview.length, 0);
  const availabilityLabel =
    spotsRemaining === null
      ? "Spots available"
      : spotsRemaining === 0
      ? canJoinWaitlist ? "Full — join waitlist" : "Full"
      : spotsRemaining <= 2
        ? `Only ${spotsRemaining} spot${spotsRemaining === 1 ? "" : "s"} left`
        : `${spotsRemaining} spots available`;
  const availabilityToneClass =
    spotsRemaining === null
      ? "is-open"
      : spotsRemaining === 0
      ? "is-full"
      : spotsRemaining <= 2
        ? "is-limited"
        : "is-open";
  // startDateTime is a venue wall clock stamped Z, not a real instant, so it
  // cannot be subtracted from now directly — moment.utc().diff() applied the
  // fictional offset and shortened the window by seven hours in Pacific summer,
  // telling a player 25 hours out that cancellation had already closed.
  // Derived here, where `lesson` is guaranteed loaded — the notice and the drawer
  // both read it, and it is null for a class with no stated level.
  const levelRequirement = levelRequirementOf(lesson);
  // Classes to offer someone who comes out under the requirement. Filtered on the
  // level the API gives us, which is the same free-text label the notice reads, so
  // a class with no level never shows up as a suggestion.
  const levelSuggestions = relatedLessons.filter(
    (candidate) =>
      String(candidate.id) !== String(lesson.id) &&
      candidate.level !== null &&
      levelRequirement !== null &&
      candidate.level < levelRequirement,
  );

  /**
   * Persists the level the quiz suggested.
   *
   * `usta_rating` and ONLY `usta_rating`. It is the one rating field a player can
   * write, it is on the NTRP scale the quiz produces, and the seeding logic
   * converts it properly through RATING_CONFIG.seedLookup when it needs a ladder
   * seed. `self_rated_seed`, `starting_rating` and `current_rating` are all TPR
   * and are written by the rating engine — putting an NTRP number in any of them
   * seeds the player about a level and a half low.
   *
   * Returns false when the API refuses: a rating locks once the player has been
   * seeded (409 self_rating_locked), and a played rating should outrank a quiz.
   */
  const saveSelfRatedLevel = async (level: number) => {
    if (!authToken) return false;
    try {
      await patchPlayerPersonalDetails({ token: authToken, body: { usta_rating: level } });
      return true;
    } catch {
      return false;
    }
  };

  const hoursUntilLesson = hoursUntilFloating(lesson.startDateTime);
  // Unreadable start means we do not know, and we must not close the window on
  // a guess — that costs the player a refund they are entitled to.
  const isCancellationWindowClosed = hoursUntilLesson !== null && hoursUntilLesson < 24;
  const whatToBring = lesson.highlights?.length ? lesson.highlights : ["Racket", "Water", "Tennis shoes"];
  const heroBandLabel = lesson.startDateTime
    ? `${moment.utc(lesson.startDateTime).format("dddd").toUpperCase()} · ${moment
        .utc(lesson.startDateTime)
        .format("MMM D")
        .toUpperCase()}`
    : dateLabel.toUpperCase();
  const availabilityMetaLabel =
    spotsRemaining === null
      ? "Spots available"
      : spotsRemaining === 0
      ? canJoinWaitlist ? "Full — join waitlist" : "Full"
      : spotsRemaining <= 2
        ? `Only ${spotsRemaining} spot${spotsRemaining === 1 ? "" : "s"} left`
        : `${spotsRemaining} spots available`;
  const groupCoachFee = parseMoney(lesson.pricePerPlayer) ?? 0;
  const groupCreditFee = Math.round(groupCoachFee * 0.03 * 100) / 100;
  const groupServiceFee = 1;
  const groupUsesCredits = paymentChoice === "credits" && availableCredits > 0 && selectedCreditId != null;
  const isPayOnCourtChoice = paymentChoice === "pay-on-court";
  const groupTotalDue = groupUsesCredits
    ? groupCoachFee + groupServiceFee
    : isPayOnCourtChoice
      ? groupCoachFee
      : groupCoachFee + groupCreditFee + groupServiceFee;
  const paymentDueLine = currentBookingState.paymentDue
    ? `Pay ${formatMoney(groupCoachFee)} to coach on the day`
    : null;
  const handleWaitlistAction = async (action: "join" | "leave") => {
    if (!lesson?.id) return;
    if (!authToken) {
      promptSignIn();
      return;
    }

    setBookingPayOnCourt(true);
    setPackagePurchaseError(null);
    setWaitlistMessage(null);
    try {
      const result = await runGroupLessonWaitlistAction({
        mutate: async () => action === "join"
          ? joinGroupLessonWaitlist({ token: authToken, lessonId: lesson.id })
          : leaveGroupLessonWaitlist({ token: authToken, lessonId: lesson.id }).then(() => undefined),
        applySuccess: response => setLesson(current => current?.id === lesson.id ? {
          ...current,
          waitlistPosition: response?.waitlist_position,
          waitlistCount: response?.waitlist_count ?? Math.max((current.waitlistCount ?? 1) - 1, 0),
        } : current),
        refresh: refreshLesson,
      });
      setWaitlistMessage(`${action === "join" ? "You joined the waitlist." : "You left the waitlist."}${result.refreshFailed ? " Lesson details could not refresh. Reload to see the latest availability." : ""}`);
    } catch (error) {
      if (isLessonNotFullError(error)) {
        try {
          await refreshLesson();
          return;
        } catch (refreshError) {
          setPackagePurchaseError(getErrorMessage(refreshError, "Unable to refresh this lesson."));
          return;
        }
      }
      setPackagePurchaseError(
        getErrorMessage(error, action === "join" ? "Unable to join the waitlist." : "Unable to leave the waitlist."),
      );
    } finally {
      setBookingPayOnCourt(false);
    }
  };
  const handleShare = async () => {
    const shareUrl = buildGroupLessonShareUrl(lesson.id);
    if (!shareUrl) return;

    if (navigator.share) {
      try {
        await navigator.share({
          title: lesson.title,
          text: `Join ${lesson.title} with ${coachName}`,
          url: shareUrl,
        });
        return;
      } catch {
        // fall through to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // no-op fallback
    }
  };

  const closeCancelFlow = () => {
    if (cancelInFlight) return;
    setCancelFlowState("closed");
    setCancelError(null);
  };

  const handleCancelBooking = async () => {
    if (!lesson?.id) return;
    const token =
      user?.session?.access_token ??
      user?.access_token ??
      user?.token ??
      getStoredAuthToken({ preferScheme: "Token" }) ??
      getStoredAuthToken({ preferScheme: "token" });

    if (!token) {
      setCancelError("Sign in to cancel this booking.");
      return;
    }

    if (isCancellationWindowClosed) {
      setCancelError("Cancellation is only available more than 24 hours before the lesson starts.");
      return;
    }

    setCancelInFlight(true);
    setCancelError(null);

    try {
      const response = await updatePlayerLesson({
        token,
        lessonId: lesson.id,
        status: "CANCELLED",
      });
      setCancelSuccessMessage(
        getErrorMessage(
          { data: response as Record<string, unknown> },
          "Your group lesson booking has been cancelled and any refund has been initiated.",
        ),
      );
      setCancelFlowState("success");
      setLesson((current) =>
        current
          ? {
              ...current,
              availableSpots:
                current.availableSpots === null || current.spotLimit === null
                  ? null
                  : Math.min(current.availableSpots + 1, current.spotLimit),
              participants: current.participants.slice(0, Math.max(current.participants.length - 1, 0)),
            }
          : current,
      );
    } catch (error) {
      setCancelError(getErrorMessage(error, "Unable to cancel this booking right now."));
    } finally {
      setCancelInFlight(false);
    }
  };

  const handleCancelSuccessClose = () => {
    navigate("/group-lessons", {
      state: groupLessonsReturnState ? { groupLessonsState: groupLessonsReturnState } : undefined,
    });
  };

  const cancelFlowOverlay =
    cancelFlowState === "closed" ? null : (
      <div className={`group-lesson-details__cancel-flow group-lesson-details__cancel-flow--${cancelFlowState}`}>
        <div
          className="group-lesson-details__cancel-backdrop"
          onClick={cancelFlowState === "confirm" ? closeCancelFlow : undefined}
        />
        <div className="group-lesson-details__cancel-dialog" role="dialog" aria-modal="true">
          {cancelFlowState === "confirm" ? (
            <>
              <div className="group-lesson-details__cancel-header">
                <button
                  type="button"
                  className="group-lesson-details__cancel-back"
                  onClick={closeCancelFlow}
                  aria-label="Back"
                >
                  <ArrowLeft aria-hidden />
                </button>
                <div className="group-lesson-details__cancel-title">Cancel booking</div>
              </div>
              <div className="group-lesson-details__cancel-body">
                <h2 className="group-lesson-details__cancel-headline">Cancel and get a full refund</h2>
                <p className="group-lesson-details__cancel-copy">
                  You&apos;re more than 24 hours out, so your booking can be cancelled and any eligible refund will be initiated.
                </p>

                <div className="group-lesson-details__cancel-session-card">
                  <h3>{lesson.title}</h3>
                  <div className="group-lesson-details__cancel-session-list">
                    <div>
                      <span aria-hidden>📅</span>
                      <span>{dateLabel}</span>
                    </div>
                    <div>
                      <span aria-hidden>🕐</span>
                      <span>
                        {timeRange} · {lesson.durationMinutes} min
                      </span>
                    </div>
                    <div>
                      <span aria-hidden>📍</span>
                      <span>{lesson.locationName}</span>
                    </div>
                  </div>
                </div>

                <div className="group-lesson-details__cancel-refund-card">
                  <span aria-hidden>✓</span>
                  <div>
                    <strong>Refund initiated</strong>
                    <p>
                      Your participation will be cancelled and any refund will be sent back to the original payment method.
                    </p>
                  </div>
                </div>

                <div className="group-lesson-details__cancel-note">
                  <span aria-hidden>👋</span>
                  <p>Any waitlisted player can be notified that a spot has opened.</p>
                </div>

                {cancelError ? <p className="group-lesson-details__cancel-error">{cancelError}</p> : null}
              </div>
              <div className="group-lesson-details__cancel-footer">
                <button
                  type="button"
                  className="group-lesson-details__cancel-secondary"
                  onClick={closeCancelFlow}
                  disabled={cancelInFlight}
                >
                  Keep booking
                </button>
                <button
                  type="button"
                  className="group-lesson-details__cancel-primary"
                  onClick={() => void handleCancelBooking()}
                  disabled={cancelInFlight || isCancellationWindowClosed}
                >
                  {cancelInFlight ? "Cancelling..." : "Yes, cancel"}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="group-lesson-details__cancel-header group-lesson-details__cancel-header--centered">
                <div className="group-lesson-details__cancel-title">Booking cancelled</div>
              </div>
              <div className="group-lesson-details__cancel-body group-lesson-details__cancel-body--success">
                <div className="group-lesson-details__cancel-success-mark" aria-hidden>
                  ✓
                </div>
                <h2 className="group-lesson-details__cancel-headline">Booking cancelled</h2>
                <p className="group-lesson-details__cancel-copy">
                  Your {lesson.title} on{" "}
                  {lesson.startDateTime
                    ? moment.utc(lesson.startDateTime).format("dddd")
                    : dateLabel}{" "}
                  has been cancelled.
                </p>
                <div className="group-lesson-details__cancel-refund-card">
                  <span aria-hidden>💰</span>
                  <div>
                    <strong>Refund processing</strong>
                    <p>
                      {cancelSuccessMessage ??
                        "If a payment was taken, the refund has been initiated to the original payment method."}
                    </p>
                  </div>
                </div>
                <div className="group-lesson-details__cancel-success-card">
                  <strong>Looking for another group lesson?</strong>
                  <p>Browse upcoming sessions or check out other dates for this class.</p>
                </div>
              </div>
              <div className="group-lesson-details__cancel-footer group-lesson-details__cancel-footer--single">
                <button
                  type="button"
                  className="group-lesson-details__cancel-primary"
                  onClick={handleCancelSuccessClose}
                >
                  Find another group lesson
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );

  return (
    <MainLayout mobileChrome="home" desktopChrome="home" showDesktopNav={true} pageClassName="group-lesson-details-page">
      <div className="group-lesson-details" style={themeVars}>
        <div className="group-lesson-details__inner">
          <div className="group-lesson-details__shell">
            {cancelFlowOverlay}
            <div className="group-lesson-details__topbar">
              <button
                type="button"
                className="group-lesson-details__back-link"
                onClick={goBackToGroupLessons}
              >
                <ArrowLeft aria-hidden />
                <span className="group-lesson-details__back-label">Back to group lessons</span>
              </button>
              <div className="group-lesson-details__topbar-title">Class details</div>
              <div className="group-lesson-details__topbar-actions">
                <button type="button" className="group-lesson-details__topbar-action" onClick={() => void handleShare()}>
                  <Share2 aria-hidden />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  className="group-lesson-details__topbar-close"
                  onClick={goBackToGroupLessons}
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="group-lesson-details__layout">
              <section className="group-lesson-details__content">
                <header className="group-lesson-details__hero">
                  <div className="group-lesson-details__badge-row">
                    <span className="group-lesson-details__hero-badge group-lesson-details__hero-badge--primary">
                      {heroBandLabel}
                    </span>
                    <span className="group-lesson-details__hero-badge group-lesson-details__hero-badge--level">
                      {levelLabel}
                    </span>
                    <span className="group-lesson-details__hero-badge">{lesson.focus}</span>
                    {lesson.courtSurface ? (
                      <span className="group-lesson-details__hero-badge">{lesson.courtSurface} court</span>
                    ) : null}
                  </div>
                  <div className="group-lesson-details__hero-body">
                    <h1 className="group-lesson-details__hero-title">{lesson.title}</h1>
                    <LevelRequirementNotice
                      requirement={levelRequirement}
                      onOpenLevelCheck={() => setLevelCheckOpen(true)}
                    />
                    <p className="group-lesson-details__hero-copy">{lesson.description}</p>
                    <div className="group-lesson-details__hero-meta">
                      <div className="group-lesson-details__hero-meta-item">
                        <Clock aria-hidden />
                        <span>
                          {timeRange} · {lesson.durationMinutes} min
                        </span>
                      </div>
                      <div className="group-lesson-details__hero-meta-item">
                        <MapPin aria-hidden />
                        <span>
                          {lesson.locationName}
                          {lesson.distanceMiles > 0 ? ` · ${lesson.distanceMiles.toFixed(1)} mi` : " · nearby"}
                        </span>
                      </div>
                      <div className="group-lesson-details__hero-meta-item group-lesson-details__hero-meta-item--spots">
                        <span className="group-lesson-details__hero-emoji" aria-hidden>👥</span>
                        <span className={`group-lesson-details__hero-availability ${availabilityToneClass}`}>
                          {availabilityMetaLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                </header>

                {lesson.cancelled ? (
                  <section className="group-lesson-details__section group-lesson-details__section--cancelled">
                    <div className="group-lesson-details__cancelled-banner" role="alert">
                      <div className="group-lesson-details__cancelled-icon" aria-hidden>
                        ⚠
                      </div>
                      <div className="group-lesson-details__cancelled-copy">
                        <strong>This lesson has been cancelled</strong>
                        <span>The coach cancelled this class, so it can no longer be booked.</span>
                      </div>
                    </div>
                  </section>
                ) : null}

                {waitlistMessage ? <p role="status">{waitlistMessage}</p> : null}
                {shouldShowStatus ? <>
                  <GroupLessonWaitlistStatus lesson={lesson} pending={bookingPayOnCourt} onLeave={() => void handleWaitlistAction("leave")} />
                  {isWaitlisted && packagePurchaseError ? <p role="alert">{packagePurchaseError}</p> : null}
                </> : null}

                {isBooked && !lesson.cancelled ? (
                  <section className="group-lesson-details__section group-lesson-details__section--booked">
                    <div className="group-lesson-details__booked-banner">
                      <div className="group-lesson-details__booked-icon" aria-hidden>
                        ✓
                      </div>
	                      <div className="group-lesson-details__booked-copy">
	                        <strong>You&apos;re booked</strong>
	                        <span>Your spot is confirmed for this class.</span>
	                        {paymentDueLine ? <span>{paymentDueLine}</span> : null}
	                      </div>
                    </div>
                  </section>
                ) : null}

                <section className="group-lesson-details__section">
                  <h2 className="group-lesson-details__section-label">Who's joining</h2>
                  <div className="group-lesson-details__card">
                    {confirmedCount > 0 ? (
                      <>
                        <div className="group-lesson-details__participants-head">
                          <div className="group-lesson-details__participants-stack" aria-hidden>
                            {participantsPreview.map((participant) => (
                              <span
                                key={participant.id}
                                className="group-lesson-details__participants-stack-item"
                              >
                                {buildInitials(participant.name).slice(0, 1)}
                              </span>
                            ))}
                            {hiddenParticipantsCount > 0 ? (
                              <span className="group-lesson-details__participants-stack-more">
                                +{hiddenParticipantsCount}
                              </span>
                            ) : null}
                          </div>
                          <div className="group-lesson-details__participants-summary">
                            <strong>
                              {lesson.spotLimit === null
                                ? `${confirmedCount} player${confirmedCount === 1 ? "" : "s"} booked`
                                : `${confirmedCount} of ${lesson.spotLimit} players booked`}
                            </strong>
                            <span className={spotsRemaining !== 0 ? "is-open" : "is-full"}>
                              {spotsRemaining === null
                                ? "Spots still open"
                                : spotsRemaining > 0
                                ? `${spotsRemaining} spot${spotsRemaining === 1 ? "" : "s"} still open`
                                : "Class is full"}
                            </span>
                          </div>
                        </div>
                        <ul className="group-lesson-details__participants-list">
                          {participantRows.map((participant) => (
                            <li key={participant.id} className="group-lesson-details__participant">
                              <Avatar
                                className="group-lesson-details__participant-avatar"
                                name={participant.name}
                                src={participant.avatarUrl}
                                id={participant.id}
                                size={32}
                                decorative
                              />
                              <div className="group-lesson-details__participant-body">
                                <span className="group-lesson-details__participant-name">{participant.name}</span>
                                {participant.skillLevel || participant.focusArea ? (
                                  <span className="group-lesson-details__participant-meta">
                                    {participant.skillLevel}
                                    {participant.focusArea ? `${participant.skillLevel ? " • " : ""}${participant.focusArea}` : ""}
                                  </span>
                                ) : null}
                                {participant.joinedLabel ? (
                                  <span className="group-lesson-details__participant-joined">
                                    {participant.joinedLabel}
                                  </span>
                                ) : null}
                              </div>
                              <span className="group-lesson-details__participant-status">
                                {formatParticipantStatus(participant.status, participant.paymentStatus, participant.paymentMethod)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <div className="group-lesson-details__participants-empty">
                        <p>
                          Be the first to book.
                          {spotsRemaining === null ? "" : ` ${spotsRemaining} spots are available right now.`}
                        </p>
                      </div>
                    )}
                  </div>
                </section>

                <section className="group-lesson-details__section">
                  <h2 className="group-lesson-details__section-label">What to bring</h2>
                  <div className="group-lesson-details__bring-list">
                    {whatToBring.map((item) => (
                      <span key={item} className="group-lesson-details__bring-chip">
                        {item}
                      </span>
                    ))}
                  </div>
                </section>

                <section className="group-lesson-details__section">
                  <h2 className="group-lesson-details__section-label">Location</h2>
                  <div className="group-lesson-details__card">
                    <h3 className="group-lesson-details__card-title">{lesson.locationName}</h3>
                    <p className="group-lesson-details__card-copy">{lesson.locationCity}</p>
                    <ul className="group-lesson-details__location-list">
                      <li>🎾 {lesson.court ? `Court ${lesson.court}` : "Court assignment shared before class"}</li>
                      <li>📍 {lesson.distanceMiles > 0 ? `${lesson.distanceMiles.toFixed(1)} mi away` : "Nearby location"}</li>
                    </ul>
                    <a
                      className="group-lesson-details__secondary-action"
                      href={`https://maps.google.com/?q=${encodeURIComponent(lesson.locationName)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Get directions
                    </a>
                  </div>
                </section>

                <section className="group-lesson-details__section">
                  <h2 className="group-lesson-details__section-label">Your coach</h2>
                  <div className="group-lesson-details__card">
                    <div className="group-lesson-details__coach-panel">
                      <Avatar
                        className="group-lesson-details__coach-avatar"
                        name={coachName}
                        src={coachAvatar}
                        id={lesson.coachId}
                        size={52}
                        decorative
                      />
                      <div className="group-lesson-details__coach-meta">
                        <p className="group-lesson-details__coach-name">{coachName}</p>
                        <div className="group-lesson-details__coach-cert-list">
                          <span className="group-lesson-details__coach-cert">Matchplay Coach</span>
                          <span className="group-lesson-details__coach-cert">{lesson.skillLabel}</span>
                        </div>
                      </div>
                    </div>
                    <p className="group-lesson-details__card-copy">
                      {lesson.focus}. Expect a clear structure, live coaching, and a strong emphasis on quality reps.
                    </p>
                    <Link to={`/coaches/${lesson.coachId}`} className="group-lesson-details__coach-link">
                      View full profile →
                    </Link>
                  </div>
                </section>

                {relatedLessons.length > 0 ? (
                  <section className="group-lesson-details__section">
                    <h2 className="group-lesson-details__section-label">Other dates for this class</h2>
                    <div className="group-lesson-details__related-list">
                      {relatedLessons.map((relatedLesson) => {
                        const relatedDateLabel = relatedLesson.startDateTime
                          ? moment.utc(relatedLesson.startDateTime).format("dddd, MMMM D")
                          : relatedLesson.date;
                        const relatedSpots = relatedLesson.availableSpots === null ? null : Math.max(relatedLesson.availableSpots, 0);
                        const relatedPrice = relatedLesson.pricePerPlayer.replace(" per player", "");

                        return (
                          <button
                            key={relatedLesson.id}
                            type="button"
                            className="group-lesson-details__related-card"
                            onClick={() => {
                              if (!isSignedIn) {
                                promptSignIn();
                                return;
                              }
                              navigate(`/booking/confirm?groupLesson=${relatedLesson.id}`, {
                                state: {
                                  groupLessonId: relatedLesson.id,
                                  groupLessonsState: groupLessonsReturnState,
                                },
                              });
                            }}
                          >
                            <div className="group-lesson-details__related-copy">
                              <strong>{relatedDateLabel.toUpperCase()}</strong>
                              <span>
                                {relatedLesson.startTime}
                                {relatedSpots === null ? "" : ` · ${relatedSpots} spot${relatedSpots === 1 ? "" : "s"} left`}
                              </span>
                            </div>
                            <span className="group-lesson-details__related-price">{relatedPrice}</span>
                            <span className="group-lesson-details__related-arrow" aria-hidden>
                              →
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ) : null}
              </section>

              <aside className="group-lesson-details__booking-rail">
                <div className="group-lesson-details__booking-card">
                  {isBooked ? (
                    <>
                      <div className="group-lesson-details__rail-booked-banner">
                        <div className="group-lesson-details__booked-icon" aria-hidden>
                          ✓
                        </div>
	                        <div className="group-lesson-details__booked-copy">
	                          <strong>You&apos;re booked</strong>
	                          <span>Your place is confirmed.</span>
	                          {paymentDueLine ? <span>{paymentDueLine}</span> : null}
	                        </div>
                      </div>

                      <div className="group-lesson-details__booking-meta">
                        <div className="group-lesson-details__booking-meta-item">
                          <CalendarDays aria-hidden />
                          <span>{dateLabel}</span>
                        </div>
                        <div className="group-lesson-details__booking-meta-item">
                          <Clock aria-hidden />
                          <span>
                            {timeRange} · {lesson.durationMinutes} min
                          </span>
                        </div>
                        <div className="group-lesson-details__booking-meta-item">
                          <MapPin aria-hidden />
                          <span>{lesson.locationName}</span>
                        </div>
                        <div className="group-lesson-details__booking-meta-item">
                          <Users aria-hidden />
                          <span>with {coachName}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="group-lesson-details__message-action"
                        onClick={() => navigate(`/coaches/${lesson.coachId}`)}
                      >
                        <MessageCircle aria-hidden />
                        <span>Message coach</span>
                      </button>

                  <button
                    type="button"
                    className="group-lesson-details__cancel-action"
                    onClick={() => {
                      setCancelError(null);
                      setCancelFlowState("confirm");
                    }}
                  >
                    Cancel booking
                  </button>

                      <p className="group-lesson-details__checkout-caption group-lesson-details__checkout-caption--centered">
                        {isCancellationWindowClosed
                          ? "Cancellation is no longer available within 24 hours of class."
                          : "Free cancellation up to 24 hours before class"}
                      </p>
                    </>
                  ) : isFull ? (
                    <>
                      <p className="group-lesson-details__booking-label">Class is full</p>
                      {isWaitlisted ? (
                        <p className="group-lesson-details__booking-price-caption">
                          You&apos;re #{lesson.waitlistPosition} on waitlist · {lesson.waitlistCount ?? 0} waiting
                        </p>
                      ) : (
                        <p className="group-lesson-details__booking-price-caption">
                          {canJoinWaitlist ? "Join the waitlist for this session." : "This class is currently full."}
                        </p>
                      )}
                      {packagePurchaseError ? <p className="group-lesson-details__checkout-error">{packagePurchaseError}</p> : null}
                      <button
                        type="button"
                        className="group-lesson-details__checkout-action"
                        disabled={bookingPayOnCourt || (!isWaitlisted && !canJoinWaitlist)}
                        onClick={() => void handleWaitlistAction(isWaitlisted ? "leave" : "join")}
                      >
                        {bookingPayOnCourt
                          ? isWaitlisted
                            ? "Leaving waitlist..."
                            : "Joining waitlist..."
                          : isWaitlisted
                            ? "Leave waitlist"
                            : canJoinWaitlist ? "Join waitlist" : "Full"}
                      </button>
                      <p className="group-lesson-details__checkout-caption">
                        {lesson.cancelled ? "This class has been cancelled." : "This class is currently full."}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="group-lesson-details__booking-label">
                        {isSignedIn ? "Confirm this session" : "Sign in to book"}
                      </p>
                      <p className="group-lesson-details__booking-price">{formatMoney(groupTotalDue)}</p>
                      <p className="group-lesson-details__booking-price-caption">
                        {isPayOnCourtChoice
                          ? `${formatMoney(groupCoachFee)} due to your coach on the day (cash/Venmo)`
                          : lesson.title}
                      </p>

                      <div className="group-lesson-details__booking-meta">
                        <div className="group-lesson-details__booking-meta-item">
                          <CalendarDays aria-hidden />
                          <span>{dateLabel}</span>
                        </div>
                        <div className="group-lesson-details__booking-meta-item">
                          <Clock aria-hidden />
                          <span>
                            {timeRange} · {lesson.durationMinutes} min
                          </span>
                        </div>
                        <div className="group-lesson-details__booking-meta-item">
                          <MapPin aria-hidden />
                          <span>{lesson.locationName}</span>
                        </div>
                        <div className="group-lesson-details__booking-meta-item">
                          <Users aria-hidden />
                          <span>with {coachName}</span>
                        </div>
                      </div>

	                      <div className="group-lesson-details__booking-pill group-lesson-details__booking-pill--payment">
	                        {isSignedIn
	                          ? isPayOnCourtChoice
	                            ? "Pay on the day"
	                            : "Needs payment"
	                          : "Sign in required"}
	                      </div>

                      <div className="group-lesson-details__price-breakdown">
                        <div><span>Coach fee</span><strong>${groupCoachFee.toFixed(2)}</strong></div>
                        {!groupUsesCredits && !isPayOnCourtChoice ? (
                          <div><span>Credit fee</span><strong>${groupCreditFee.toFixed(2)}</strong></div>
                        ) : null}
                        {!isPayOnCourtChoice ? (
                          <div><span>Service fee</span><strong>${groupServiceFee.toFixed(2)}</strong></div>
                        ) : null}
                      </div>

                      {isSignedIn ? (
                      <div className="group-lesson-details__payment-panel">
                        <p className="group-lesson-details__status-pending">Choose how you want to pay.</p>

                        <div className="group-lesson-details__payment-choice">
	                          {availableCredits > 0 ? (
                            <label className={`group-lesson-details__payment-option${paymentChoice === "credits" ? " is-selected" : ""}`}>
                              <input
                                type="radio"
                                name="group-payment-choice"
                                checked={paymentChoice === "credits"}
                                onChange={() => setPaymentChoice("credits")}
                                disabled={!selectedCreditId}
                              />
                              <span>🎟️</span>
                              <span>
                                {availableCredits} group credit{availableCredits === 1 ? "" : "s"} available
                              </span>
	                            </label>
	                          ) : null}
                          {coachAllowsPayOnCourt ? (
                            <label className={`group-lesson-details__payment-option${paymentChoice === "pay-on-court" ? " is-selected" : ""}`}>
                              <input
                                type="radio"
                                name="group-payment-choice"
                                checked={paymentChoice === "pay-on-court"}
                                onChange={() => setPaymentChoice("pay-on-court")}
                              />
                              <span aria-hidden>💵</span>
                              <span>Pay on court — cash or Venmo with your coach</span>
                            </label>
                          ) : null}
	                          <label className={`group-lesson-details__payment-option${paymentChoice === "apple-pay" ? " is-selected" : ""}`}>
                            <input
                              type="radio"
                              name="group-payment-choice"
                              checked={paymentChoice === "apple-pay"}
                              onChange={() => setPaymentChoice("apple-pay")}
                            />
                            <span aria-hidden>🍎</span>
                            <span>Apple Pay</span>
                          </label>
                          <label className={`group-lesson-details__payment-option${paymentChoice === "card" ? " is-selected" : ""}`}>
                            <input
                              type="radio"
                              name="group-payment-choice"
                              checked={paymentChoice === "card"}
                              onChange={() => setPaymentChoice("card")}
                            />
                            <span>Credit card</span>
                          </label>
                        </div>

                        {paymentChoice === "apple-pay" ? (
                          <div className="group-lesson-details__payment-block">
                            <p>Continue to checkout to complete Apple Pay.</p>
                          </div>
                        ) : null}

                        {paymentChoice === "card" ? (
                          <div className="group-lesson-details__payment-block">
                            {paymentMethodsLoading ? <p>Loading cards...</p> : null}
                            {paymentMethods.length > 0 ? (
                              <select
                                value={selectedPaymentMethodId ?? ""}
                                onChange={(event) => setSelectedPaymentMethodId(event.target.value)}
                              >
                                {paymentMethods.map((method) => {
                                  const card = method.card;
                                  const label = `${card?.brand ?? "Card"} .... ${card?.last4 ?? ""}`;
                                  return (
                                    <option key={method.id} value={method.id}>
                                      {label}
                                    </option>
                                  );
                                })}
                              </select>
                            ) : !paymentMethodsLoading ? (
                              <p>No saved card yet. Continue to checkout to add one.</p>
                            ) : null}
                          </div>
                        ) : null}

                        {availableCredits === 0 ? (
                          <div className={`group-lesson-details__credits-package${creditsPackageOpen ? " is-open" : ""}`}>
                            <button
                              type="button"
                              className="group-lesson-details__credits-package-toggle"
                              onClick={() => setCreditsPackageOpen((open) => !open)}
                              aria-expanded={creditsPackageOpen}
                            >
                              <span aria-hidden>🎟️</span>
                              <span>
                                <strong>Reserve a lesson package</strong>
                                <small>Charged when you buy</small>
                              </span>
                              <ChevronDown aria-hidden />
                            </button>
                            {creditsPackageOpen ? (
                              <div className="group-lesson-details__credits-package-panel">
                                <p>Buy credits now and use them on this lesson. Your card is charged when you buy.</p>
                                {packagesLoading ? <p>Loading packages...</p> : null}
                                {packagesError ? <p className="group-lesson-details__checkout-error">{packagesError}</p> : null}
                                {!packagesLoading && !packagesError && packageOptions.length === 0 ? <p>No group packages are available right now.</p> : null}
                                {packageOptions.map((lessonPackage) => {
                                  const total = parseMoney(lessonPackage.total_price);
                                  const perCredit = total != null ? total / lessonPackage.lesson_count : null;
                                  const isSelectedPackage = selectedPackage?.id === lessonPackage.id;
                                  const isBestValue = bestValuePackage?.id === lessonPackage.id;
                                  return (
                                    <button
                                      type="button"
                                      key={lessonPackage.id}
                                      className={`group-lesson-details__package-tier${isSelectedPackage ? " is-selected" : ""}`}
                                      onClick={() => setSelectedPackageId(String(lessonPackage.id))}
                                    >
                                      <span>
                                        <strong>
                                          {lessonPackage.name || `${lessonPackage.lesson_count} lesson package`}
                                          {isBestValue ? <em>Best value</em> : null}
                                        </strong>
                                        {lessonPackage.description ? <small>{lessonPackage.description}</small> : null}
                                        <small>
                                          {lessonPackage.lesson_count} credits ·{" "}
                                          {perCredit != null ? `${formatMoney(perCredit)}/credit` : formatPackageLessonTypes(lessonPackage.lesson_types_allowed)}
                                        </small>
                                        <small>
                                          {formatPackageValidity(lessonPackage.validity_months)} ·{" "}
                                          {formatPackageLessonTypes(lessonPackage.lesson_types_allowed)}
                                        </small>
                                      </span>
                                      <span>
                                        <strong>{formatMoney(lessonPackage.total_price)}</strong>
                                      </span>
                                    </button>
                                  );
                                })}
                                {selectedPackagePricing ? (
                                  <p>
                                    {formatMoney(selectedPackagePricing.packagePrice)} package +{" "}
                                    {formatMoney(selectedPackagePricing.creditFee)} card processing ={" "}
                                    <strong>{formatMoney(selectedPackagePricing.total)} total</strong>
                                  </p>
                                ) : null}
                                <button
                                  type="button"
                                  className="group-lesson-details__buy-package"
                                  onClick={() => void handleBuyPackageAndApply()}
                                  disabled={!selectedPackage || purchasingPackage || paymentMethodsLoading}
                                  aria-busy={purchasingPackage}
                                >
                                  {purchasingPackage ? "Reserving package..." : "Reserve with saved card"}
                                </button>
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                      ) : null}

                      {creditsLoading ? <p className="group-lesson-details__checkout-caption">Checking credits...</p> : null}
                      {creditsError ? <p className="group-lesson-details__checkout-error">{creditsError}</p> : null}
                      {packagePurchaseError ? <p className="group-lesson-details__checkout-error">{packagePurchaseError}</p> : null}
                      {pendingCreditConfirm && !isBooked ? (
                        <div className="group-lesson-details__status-pending" role="status">
                          <p><strong>Your credit was applied. One step left.</strong></p>
                          <p>We could not confirm your spot automatically. Finish confirming without using another credit.</p>
                          <button
                            type="button"
                            className="group-lesson-details__checkout-action"
                            disabled={bookingWithCredits}
                            onClick={() => void handleRetryCreditConfirm()}
                          >
                            {bookingWithCredits ? "Confirming..." : "Finish confirming your spot"}
                          </button>
                        </div>
                      ) : null}

                      <button
                        type="button"
                        className="group-lesson-details__checkout-action"
                        disabled={lesson.cancelled || spotsRemaining === 0 || isBooked || bookingWithCredits || bookingPayOnCourt || Boolean(pendingCreditConfirm)}
                        onClick={() => {
                          if (!isSignedIn) {
                            promptSignIn();
                            return;
                          }
                          if (paymentChoice === "credits" && availableCredits > 0 && selectedCreditId) {
                            void handleBookWithCredits();
                            return;
                          }
                          if (paymentChoice === "pay-on-court") {
                            void handleBookPayOnCourt();
                            return;
                          }
                          navigate(`/booking/confirm?groupLesson=${lesson.id}`, {
                            state: {
                              groupLessonId: lesson.id,
                              groupLessonsState: groupLessonsReturnState,
                            },
                          });
                        }}
                      >
                        {lesson.cancelled
                          ? "Cancelled"
                          : bookingWithCredits
                            ? "Applying credits..."
                            : bookingPayOnCourt
                              ? "Booking..."
                            : isBooked
                              ? "Booked"
                              : spotsRemaining === 0
                                ? canJoinWaitlist ? "Join waitlist" : "Full"
                                : !isSignedIn
                                  ? "Sign in to book"
	                                  : groupUsesCredits
	                                    ? "Book with credits"
                                      : paymentChoice === "pay-on-court"
                                        ? "Book · pay on the day"
	                                    : paymentChoice === "apple-pay"
	                                      ? "Continue with Apple Pay"
	                                      : "Book now"}
                      </button>

                      <p className="group-lesson-details__checkout-caption">
                        {cancellationPolicyFor(isPayOnCourtChoice)}{" "}
                        {isPayOnCourtChoice
                            ? "Your place is held now."
                            : "Your place is held as soon as checkout completes."}{" "}
                        {CONDUCT_AGREEMENT_PREFIX}
                        {/* A button, not a link. Navigating away would drop the selected
                            payment method and everything else in this card, and the
                            agreement is the booking itself — there is no checkbox. */}
                        <button
                          type="button"
                          onClick={() => setConductOpen(true)}
                          className="group-lesson-details__conduct-link"
                        >
                          Player Code of Conduct
                        </button>
                        .
                      </p>
                    </>
                  )}
                </div>
              </aside>
            </div>

            <div
              className={`group-lesson-details__mobile-footer${
                isBooked ? " group-lesson-details__mobile-footer--booked" : ""
              }`}
            >
              {isBooked ? (
                <div className="group-lesson-details__mobile-footer-stack">
                  <button
                    type="button"
                    className="group-lesson-details__mobile-footer-secondary"
                    onClick={() => navigate(`/coaches/${lesson.coachId}`)}
                  >
                    <MessageCircle aria-hidden />
                    <span>Message coach</span>
                  </button>
                  <button
                    type="button"
                    className="group-lesson-details__mobile-footer-link"
                    onClick={() => {
                      setCancelError(null);
                      setCancelFlowState("confirm");
                    }}
                  >
                    Cancel booking
                  </button>
                </div>
              ) : isFull ? (
                <>
                  <div className="group-lesson-details__mobile-footer-price">
                    {isWaitlisted ? (
                      <>
                        <strong>You&apos;re #{lesson.waitlistPosition}</strong>
                        <span>{lesson.waitlistCount ?? 0} waiting</span>
                      </>
                    ) : (
                      <>
                        <strong>Full</strong>
                        <span>{canJoinWaitlist ? "Join the waitlist" : "No spots available"}</span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    className="group-lesson-details__mobile-footer-action"
                    disabled={bookingPayOnCourt || (!isWaitlisted && !canJoinWaitlist)}
                    onClick={() => void handleWaitlistAction(isWaitlisted ? "leave" : "join")}
                  >
                    {bookingPayOnCourt
                      ? isWaitlisted
                        ? "Leaving..."
                        : "Joining..."
                      : isWaitlisted
                        ? "Leave waitlist"
                        : canJoinWaitlist ? "Join waitlist" : "Full"}
                  </button>
                </>
              ) : (
                <>
                  <div className="group-lesson-details__mobile-footer-price">
                    <strong>{lesson.pricePerPlayer.replace(" per player", "")}</strong>
                    <span>per class</span>
                  </div>
                  <button
                    type="button"
                    className="group-lesson-details__mobile-footer-action"
                    disabled={lesson.cancelled || isBooked}
                    onClick={() => {
                      if (!isSignedIn) {
                        promptSignIn();
                        return;
                      }
                      navigate(`/booking/confirm?groupLesson=${lesson.id}`, {
                        state: {
                          groupLessonId: lesson.id,
                          groupLessonsState: groupLessonsReturnState,
                        },
                      });
                    }}
                  >
                    {lesson.cancelled
                      ? "Cancelled"
                      : isBooked
                        ? "Booked"
                        : isSignedIn
                            ? "Book now"
                            : "Sign in to book"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <CodeOfConductModal open={conductOpen} onClose={() => setConductOpen(false)} />

      <LevelCheckDrawer
        open={levelCheckOpen}
        onClose={() => setLevelCheckOpen(false)}
        className={lesson.title}
        requirement={levelRequirement}
        suggestions={levelSuggestions}
        isSignedIn={isSignedIn}
        onPromptSignIn={promptSignIn}
        onSaveLevel={saveSelfRatedLevel}
        onViewClass={(lessonId) => {
          setLevelCheckOpen(false);
          navigate(`/group-lessons/${lessonId}`);
        }}
        onBrowseAll={() => {
          setLevelCheckOpen(false);
          navigate("/group-lessons");
        }}
      />
    </MainLayout>
  );
};

export default GroupLessonDetailsPage;
