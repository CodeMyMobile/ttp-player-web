import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Autocomplete from "react-google-autocomplete";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  EyeOff,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Pencil,
  Plus,
  Send,
  Share2,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import PlayerAvatar from "./PlayerAvatar";
import { MatchLevelPrompt } from "../../components/matches/MatchLevelPrompt";
import AddConnectionsSection from "./AddConnectionsSection";
import SuggestTimeSection from "./SuggestTimeSection";
import TimeSuggestionsSection from "./TimeSuggestionsSection";
import {
  cancelMatch,
  deleteMatchNotification,
  getShareLink,
  joinMatch,
  joinMatchWaitlist,
  leaveMatch,
  leaveMatchWaitlist,
  listMatchNotifications,
  notifyMatchPlayers,
  openMatchToWaitlist,
  promoteWaitlistEntry,
  removeParticipant,
  removeWaitlistEntry,
  listRecommendedPlayers,
  searchPlayers,
  sendInvites,
  updateMatch,
} from "../services/matches";
import { rejectInvite } from "../services/invites";
import { isMatchArchivedError } from "../utils/archive";
import {
  formatWaitlistCount,
  formatWaitlistStanding,
  getMatchWaitlistState,
  readMatchWaitlist,
} from "../utils/matchWaitlist";
import { getPlayerSearchName } from "../utils/playerSearch";
import { phoneContactHref } from "../utils/privacy";
import { MatchWeatherChip } from "../../features/matchDetails/MatchWeatherRow";
import { MatchMoreMenu } from "../../features/matchDetails/MatchMoreMenu";
import { MatchStatusCard } from "../../features/matchDetails/MatchStatusCard";
import { MatchWhere } from "../../features/matchDetails/MatchWhere";
import { MessageAllSheet } from "../../features/matchDetails/MessageAllSheet";
import {
  CONTACT_STATUS_LABELS,
  contactStatuses,
  declinedSummary,
  phoneFromQuery,
  shortReasons,
  waitingSummary,
} from "../../features/matchDetails/fillModel";
import { Avatar } from "../../components/Avatar";
import { ConfirmSheet } from "../../features/matchDetails/ConfirmSheet";
import { AddToCalendarMenu } from "../../features/matchDetails/AddToCalendarMenu";
import {
  ballsLabel,
  fillLabel,
  matchFormatTitle,
  matchVenueName,
  matchWhenParts,
  ntrpLabel,
} from "../../features/matchDetails/matchDetailsModel";
import { buildMatchShareUrl } from "../../utils/shareLinks";
import {
  countUniqueMatchOccupants,
  getParticipantPhone,
  idsMatch,
  pruneParticipantFromMatchData,
  uniqueAcceptedInvitees,
  uniqueActiveParticipants,
  uniqueParticipants,
  uniqueInvitees,
} from "../utils/participants";
import { collectMemberIds, memberIsMatchHost } from "../utils/memberIdentity";
import {
  DEFAULT_EVENT_DURATION_MINUTES,
  downloadICSFile,
  ensureEventEnd,
  openGoogleCalendar,
  openOutlookCalendar,
} from "../utils/calendar";
import {
  MATCH_FORMAT_OPTIONS,
  SKILL_LEVEL_OPTIONS,
  ensureOptionPresent,
  isValidOptionValue,
} from "../utils/matchOptions";
import {
  buildMatchUpdatePayload,
  getMatchPlayerLimit,
  parsePlayerLimit,
  PLAYER_LIMIT_MIN,
  PLAYER_LIMIT_MAX,
} from "../utils/matchPayload";
import {
  getMatchPrivacy,
  isPrivateMatch as isMatchPrivate,
} from "../utils/matchPrivacy";
import {
  deriveListingVisibility,
  isLinkOnlyVisibility,
  normalizeListingVisibility,
} from "../utils/listingVisibility";
import { combineDateAndTimeToIso } from "../utils/datetime";
import {
  getAvatarInitials,
  getProfileImageFromSource,
} from "../utils/avatar";
import { formatMatchDateTimeForDisplay } from "../../utils/matchDateTime.js";
import {
  formatPhoneDisplay,
  getPhoneDigits,
  normalizePhoneValue,
} from "../services/phone";
import {
  loadRecentLocations as loadStoredLocations,
  recordRecentLocation as persistRecentLocation,
  RECENT_LOCATIONS_EVENT,
} from "../utils/recentLocations";
import {
  buildOfferedSlotOptions,
  isUnresolvedSinglesSlotMatch,
} from "../utils/matchSlotOptions";

const safeDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

// The platform's NTRP, as the ladder shows it, before the player's own declared
// USTA level: calculated_ntrp comes from their match results (ttp-api
// rating_equivalents.js), and is null until they have a rating and rating gender.
const playerRatingLabel = (profile = {}, fallback = null) => {
  const calculated = Number(profile.calculated_ntrp);
  if (profile.calculated_ntrp != null && Number.isFinite(calculated)) {
    return Number.isInteger(calculated * 10)
      ? calculated.toFixed(1)
      : calculated.toFixed(2);
  }
  return (
    profile.usta_rating ||
    profile.rating ||
    profile.skill_rating ||
    profile.ntrp_rating ||
    fallback ||
    null
  );
};

const distanceLabel = (distance) => {
  const numeric = Number(distance);
  if (!Number.isFinite(numeric)) return null;
  const rounded = Math.round(numeric * 10) / 10;
  const display = Number.isInteger(rounded)
    ? rounded.toString()
    : rounded.toFixed(1);
  const plural = Math.abs(rounded - 1) < 0.05 ? "" : "s";
  return `${display} mile${plural} away`;
};

const skillLevelString = (value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value.toString() : "";
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (trimmed.toLowerCase() === "any level") return "";
    return trimmed;
  }
  return "";
};

const skillLevelNumeric = (value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const numeric = Number.parseFloat(value);
    return Number.isNaN(numeric) ? null : numeric;
  }
  return null;
};

const asNonEmptyString = (value) => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value.toString() : null;
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  return null;
};

const sanitizeBaseUrl = (value) => {
  const str = asNonEmptyString(value);
  if (!str) return null;
  const normalized = /^https?:\/\//i.test(str)
    ? str
    : `https://${str.replace(/^\/+/, "")}`;
  try {
    const url = new URL(normalized);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    url.hash = "";
    url.search = "";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
};

const ENV_PROFILE_BASE_URL = (() => {
  const candidates = [
    import.meta.env.VITE_PLAYER_PROFILE_BASE_URL,
    import.meta.env.VITE_PLAYER_PORTAL_URL,
    import.meta.env.VITE_PLAYER_APP_URL,
    import.meta.env.VITE_APP_BASE_URL,
    import.meta.env.VITE_APP_URL,
  ];
  for (const candidate of candidates) {
    const sanitized = sanitizeBaseUrl(candidate);
    if (sanitized) return sanitized;
  }
  return null;
})();

const getProfileBaseUrl = () => {
  if (ENV_PROFILE_BASE_URL) return ENV_PROFILE_BASE_URL;
  if (typeof window !== "undefined") {
    const overrides = [
      window.__TTP_PLAYER_PROFILE_BASE_URL__,
      window.__PLAYER_PROFILE_BASE_URL__,
      window.__MATCH_PLAYER_PROFILE_BASE_URL__,
      window.location?.origin,
    ];
    for (const override of overrides) {
      const sanitized = sanitizeBaseUrl(override);
      if (sanitized) return sanitized;
    }
  }
  return null;
};

const buildProfileUrlFromString = (value) => {
  const str = asNonEmptyString(value);
  if (!str) return null;
  if (/^https?:\/\//i.test(str)) {
    return str;
  }
  if (/^www\./i.test(str)) {
    return `https://${str}`;
  }
  const baseUrl = getProfileBaseUrl();
  if (!baseUrl) return null;
  try {
    const url = new URL(str, `${baseUrl}/`);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
};

const buildProfileUrlFromPlayerId = (playerId) => {
  const idString = asNonEmptyString(playerId);
  if (!idString || !ENV_PROFILE_BASE_URL) return null;
  try {
    const url = new URL(
      encodeURIComponent(idString),
      `${ENV_PROFILE_BASE_URL}/`,
    );
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.toString();
    }
  } catch {
    return null;
  }
  return null;
};

const getProfileUrlFromSource = (source) => {
  if (!source || typeof source !== "object") return null;
  const keys = [
    "profile_url",
    "profileUrl",
    "profile_link",
    "profileLink",
    "profile_page",
    "profilePage",
    "profile_path",
    "profilePath",
    "profile_handle",
    "profileHandle",
    "permalink",
    "url",
    "link",
    "slug",
    "handle",
  ];
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
    const candidate = source[key];
    const url = buildProfileUrlFromString(candidate);
    if (url) return url;
  }
  return null;
};

const getParticipantProfileImage = (participant) => {
  if (!participant || typeof participant !== "object") return null;
  return (
    getProfileImageFromSource(participant.profile) ||
    getProfileImageFromSource(participant.player) ||
    getProfileImageFromSource(participant) ||
    null
  );
};

const getParticipantProfileUrl = (participant, playerId) => {
  if (!participant || typeof participant !== "object") {
    return buildProfileUrlFromPlayerId(playerId);
  }

  const profileUrl =
    getProfileUrlFromSource(participant.profile) ||
    getProfileUrlFromSource(participant.player) ||
    getProfileUrlFromSource(participant);
  if (profileUrl) {
    return profileUrl;
  }

  return buildProfileUrlFromPlayerId(playerId);
};

const getSkillLevelDisplay = (match) => {
  if (!match) return "";

  const directLevels = [match.skill_level, match.skillLevel];
  for (const level of directLevels) {
    const display = skillLevelString(level);
    if (display) return display;
  }

  const minRaw = match.skill_level_min ?? match.skillLevelMin;
  const maxRaw = match.skill_level_max ?? match.skillLevelMax;
  const minDisplay = skillLevelString(minRaw);
  const maxDisplay = skillLevelString(maxRaw);
  const minNumeric = skillLevelNumeric(minRaw);
  const maxNumeric = skillLevelNumeric(maxRaw);

  if (minDisplay && maxDisplay && minNumeric !== null && maxNumeric !== null) {
    return `${minDisplay} - ${maxDisplay}`;
  }
  if (minDisplay && minNumeric !== null) {
    return `${minDisplay}+`;
  }
  if (maxDisplay && maxNumeric !== null) {
    return `Up to ${maxDisplay}`;
  }
  return minDisplay || maxDisplay || "";
};

const getMatchGenderDisplay = (match) => {
  const value =
    match?.gender ??
    match?.category ??
    match?.match_gender ??
    match?.matchGender ??
    "";
  return typeof value === "string" ? value.trim() : value ? String(value) : "";
};

const getMatchBallsDisplay = (match) => {
  const value =
    match?.balls ??
    match?.ball_policy ??
    match?.ballPolicy ??
    match?.balls_policy ??
    match?.ballsPolicy ??
    "";
  return typeof value === "string" ? value.trim() : value ? String(value) : "";
};

// The status card's "N waiting" link scrolls the host down to the waitlist.
const MATCH_WAITLIST_ID = "match-waitlist";

const getVerifiedOnlyFlag = (match) =>
  Boolean(
    match?.verifiedOnly ??
      match?.verified_only ??
      match?.require_verified_rating ??
      match?.requireVerifiedRating ??
      match?.verified_rating_required ??
      match?.verifiedRatingRequired,
  );

const buildMatchDescription = ({ match, hostName }) => {
  if (!match) return "Tennis match";
  const parts = [];
  if (match.match_format || match.format) {
    parts.push(`${match.match_format || match.format}`);
  }
  if (match.location_text || match.location) {
    parts.push(`at ${match.location_text || match.location}`);
  }
  if (hostName) {
    parts.push(`hosted by ${hostName}`);
  }
  const skillLevelDisplay = getSkillLevelDisplay(match);
  if (skillLevelDisplay) {
    parts.push(`Skill level: ${skillLevelDisplay}`);
  }
  if (match.notes) {
    parts.push(match.notes);
  }
  return parts.join(". ");
};

const DEFAULT_EDIT_FORM = {
  date: "",
  time: "",
  location: "",
  latitude: null,
  longitude: null,
  matchFormat: "",
  level: "",
  notes: "",
  playerLimit: "",
};

const parseCoordinate = (value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string" && value.trim()) {
    const numeric = Number.parseFloat(value);
    return Number.isFinite(numeric) ? numeric : null;
  }
  return null;
};

const toDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const toTimeInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const hours = `${date.getHours()}`.padStart(2, "0");
  const minutes = `${date.getMinutes()}`.padStart(2, "0");
  return `${hours}:${minutes}`;
};

const combineDateTime = (date, time) => combineDateAndTimeToIso(date, time);

const isNonEmptyValue = (value) => {
  if (value === null || value === undefined) return false;
  if (typeof value === "string") {
    return value.trim().length > 0;
  }
  return true;
};

const firstNonEmptyValue = (values = []) => {
  for (const value of values) {
    if (isNonEmptyValue(value)) {
      return value;
    }
  }
  return null;
};

const getParticipantIdentityCandidates = (participant) => {
  if (!participant || typeof participant !== "object") return [];
  const profile = participant.profile || {};
  const player = participant.player || {};
  return [
    participant.match_participant_id,
    participant.matchParticipantId,
    participant.participant_id,
    participant.participantId,
    participant.player_id,
    participant.playerId,
    participant.invitee_id,
    participant.inviteeId,
    participant.id,
    profile.id,
    profile.player_id,
    profile.playerId,
    profile.user_id,
    profile.userId,
    player.id,
    player.player_id,
    player.playerId,
  ];
};

const getParticipantIdentity = (participant, fallback = null) =>
  firstNonEmptyValue(getParticipantIdentityCandidates(participant)) ?? fallback;

const getParticipantPlayerId = (participant) => {
  if (!participant || typeof participant !== "object") return null;
  const profile = participant.profile || {};
  const player = participant.player || {};
  return firstNonEmptyValue([
    participant.player_id,
    participant.playerId,
    player.id,
    player.player_id,
    player.playerId,
    profile.player_id,
    profile.playerId,
    profile.id,
  ]);
};

const participantMatchesMember = (participant, memberIdentity) => {
  if (!participant || typeof participant !== "object") return false;
  if (Array.isArray(memberIdentity)) {
    if (memberIdentity.length === 0) return false;
    return getParticipantIdentityCandidates(participant).some((candidate) =>
      memberIdentity.some((id) => idsMatch(candidate, id)),
    );
  }
  if (memberIdentity === null || memberIdentity === undefined) return false;
  return getParticipantIdentityCandidates(participant).some((candidate) =>
    idsMatch(candidate, memberIdentity),
  );
};

const getInviteIdentityCandidates = (invite) => {
  if (!invite || typeof invite !== "object") return [];
  const profile = invite.profile || {};
  const player = invite.player || {};
  const invitee = invite.invitee || {};
  return [
    invite.match_participant_id,
    invite.matchParticipantId,
    invite.participant_id,
    invite.participantId,
    invite.invitee_id,
    invite.inviteeId,
    invite.player_id,
    invite.playerId,
    invite.id,
    invite.token,
    invite.invite_token,
    invite.inviteToken,
    invite.invitation_token,
    invite.invitationToken,
    profile.id,
    profile.player_id,
    profile.playerId,
    invitee.id,
    invitee.player_id,
    invitee.playerId,
    player.id,
    player.player_id,
    player.playerId,
  ];
};

const getInviteIdentity = (invite, fallback = null) =>
  firstNonEmptyValue(getInviteIdentityCandidates(invite)) ?? fallback;

const getInviteStatus = (invite) => {
  if (!invite || typeof invite !== "object") return "";
  const statusCandidates = [
    invite.status,
    invite.invite_status,
    invite.inviteStatus,
    invite.invitation_status,
    invite.invitationStatus,
    invite.state,
  ];
  for (const candidate of statusCandidates) {
    if (candidate === undefined || candidate === null) continue;
    const normalized = candidate.toString().trim().toLowerCase();
    if (normalized) return normalized;
  }
  return "";
};

const openSmsComposer = (recipients, onToast) => {
  if (!Array.isArray(recipients) || recipients.length === 0) {
    return;
  }

  try {
    const ua =
      typeof navigator !== "undefined" && navigator.userAgent
        ? navigator.userAgent
        : "";
    const isAndroid = /Android/i.test(ua);
    const isAppleMobile = /(iPad|iPhone|iPod)/i.test(ua);

    let url = "sms:";
    if (recipients.length > 0) {
      if (isAndroid) {
        const path = recipients.map((value) => encodeURIComponent(value)).join(";");
        const addresses = encodeURIComponent(recipients.join(";"));
        url = `smsto:${path}?addresses=${addresses}`;
      } else if (isAppleMobile) {
        const addresses = encodeURIComponent(recipients.join(","));
        url = `sms:&addresses=${addresses}`;
      } else {
        const path = recipients.map((value) => encodeURIComponent(value)).join(",");
        url = `sms:${path}`;
      }
    }

    onToast?.(isAppleMobile ? "Opening Messages..." : "Opening messages...");

    if (typeof window !== "undefined") {
      window.location.href = url;
    }
  } catch (error) {
    console.error(error);
    onToast?.("We couldn't open messages", "error");
  }
};

const ACCEPTED_INVITE_STATUSES = new Set([
  "accepted",
  "confirmed",
  "joined",
  "attending",
  "yes",
]);

const DECLINED_INVITE_STATUSES = new Set([
  "declined",
  "rejected",
  "withdrawn",
  "cancelled",
]);

const PENDING_INVITE_STATUS_TOKENS = [
  "pending",
  "invited",
  "invite",
  "waiting",
  "wait",
  "request",
  "sent",
];

const PLACEHOLDER_INVITE_STATUS_TOKENS = new Set([
  "open",
  "available",
  "placeholder",
  "empty",
  "unused",
]);

const isInviteAwaitingResponse = (status) => {
  if (!status) return false;
  const normalized = status.toString().trim().toLowerCase();
  if (!normalized) return false;
  if (ACCEPTED_INVITE_STATUSES.has(normalized)) return false;
  if (DECLINED_INVITE_STATUSES.has(normalized)) return false;
  if (PENDING_INVITE_STATUS_TOKENS.some((token) => normalized === token)) {
    return true;
  }
  return PENDING_INVITE_STATUS_TOKENS.some((token) => normalized.includes(token));
};

const isInviteDeclined = (status) => {
  if (!status) return false;
  const normalized = status.toString().trim().toLowerCase();
  if (!normalized) return false;
  return DECLINED_INVITE_STATUSES.has(normalized);
};

const isPlaceholderInviteName = (value) => {
  if (!value) return true;
  const normalized = value.toString().trim().toLowerCase();
  if (!normalized) return true;
  if (normalized === "invited player") return true;
  if (normalized === "invited players") return true;
  if (normalized.includes("placeholder")) return true;
  if (normalized.includes("phantom")) return true;
  if (/^invited players?\b/.test(normalized)) return true;
  if (/^invite(?:d)? slot\b/.test(normalized)) return true;
  return /^invited player\b/.test(normalized);
};

const isPlaceholderInviteStatus = (status) => {
  if (!status) return false;
  const normalized = status.toString().trim().toLowerCase();
  if (!normalized) return false;
  if (PLACEHOLDER_INVITE_STATUS_TOKENS.has(normalized)) {
    return true;
  }
  const tokens = normalized.split(/[^a-z0-9]+/i).filter(Boolean);
  if (tokens.some((token) => PLACEHOLDER_INVITE_STATUS_TOKENS.has(token))) {
    return true;
  }
  return false;
};

const getInviteEmail = (invite) => {
  if (!invite || typeof invite !== "object") return null;
  const invitee = invite.invitee || {};
  const profile = invite.profile || {};
  const player = invite.player || {};
  const contact = invite.contact || {};
  return (
    firstNonEmptyValue([
      invite.email,
      invite.invitee_email,
      invite.inviteeEmail,
      invite.contact_email,
      invite.contactEmail,
      invitee.email,
      profile.email,
      player.email,
      contact.email,
    ]) || null
  );
};

const getInvitePhone = (invite) => {
  if (!invite || typeof invite !== "object") return null;
  const invitee = invite.invitee || {};
  const profile = invite.profile || {};
  const player = invite.player || {};
  const contact = invite.contact || {};
  return (
    firstNonEmptyValue([
      invite.phone,
      invite.invitee_phone,
      invite.inviteePhone,
      invite.contact_phone,
      invite.contactPhone,
      invitee.phone,
      profile.phone,
      player.phone,
      contact.phone,
    ]) || null
  );
};

const getInviteDisplayName = (invite, fallback = null) => {
  if (!invite || typeof invite !== "object") return fallback;
  const invitee = invite.invitee || {};
  const profile = invite.profile || {};
  const player = invite.player || {};
  const candidates = [
    invite.full_name,
    invite.fullName,
    invite.name,
    invite.display_name,
    invite.displayName,
    invite.invitee_full_name,
    invite.inviteeFullName,
    invite.invitee_name,
    invite.inviteeName,
    invitee.full_name,
    invitee.fullName,
    invitee.preferred_name,
    invitee.preferredName,
    invitee.name,
    profile.full_name,
    profile.fullName,
    profile.preferred_name,
    profile.preferredName,
    profile.name,
    profile.display_name,
    profile.displayName,
    player.full_name,
    player.fullName,
    player.name,
    player.display_name,
    player.displayName,
  ];
  const resolved = firstNonEmptyValue(candidates);
  if (resolved) return resolved;
  const email = getInviteEmail(invite);
  if (email) return email;
  const phone = getInvitePhone(invite);
  if (phone) return phone;
  return fallback ?? "Invited player";
};

const getInviteAvatar = (invite) => {
  if (!invite || typeof invite !== "object") return null;
  const sources = [
    invite,
    invite.profile,
    invite.invitee,
    invite.player,
    invite.contact,
  ];
  for (const source of sources) {
    const image = getProfileImageFromSource(source);
    if (image) return image;
  }
  return null;
};

const getInviteDeclinedAt = (invite) => {
  if (!invite || typeof invite !== "object") return null;
  return firstNonEmptyValue([
    invite.declined_at,
    invite.declinedAt,
    invite.rejected_at,
    invite.rejectedAt,
    invite.responded_at,
    invite.respondedAt,
    invite.response_at,
    invite.responseAt,
    invite.updated_at,
    invite.updatedAt,
    invite.created_at,
    invite.createdAt,
    invite.sent_at,
    invite.sentAt,
  ]);
};

const formatInviteDate = (value) => {
  const date = safeDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(date);
};

const inviteMatchesParticipant = (invite, participant) => {
  if (!invite || !participant) return false;
  const inviteIds = getInviteIdentityCandidates(invite).filter((value) =>
    isNonEmptyValue(value),
  );
  if (inviteIds.length === 0) return false;
  const participantIds = getParticipantIdentityCandidates(participant).filter(
    (value) => isNonEmptyValue(value),
  );
  if (participantIds.length === 0) return false;
  return inviteIds.some((inviteId) =>
    participantIds.some((participantId) => idsMatch(inviteId, participantId)),
  );
};

const buildInitialEditForm = (match) => {
  if (!match) return { ...DEFAULT_EDIT_FORM };
  const latitude =
    parseCoordinate(match.latitude) ?? parseCoordinate(match.lat);
  const longitude =
    parseCoordinate(match.longitude) ?? parseCoordinate(match.lng);
  const privateMatch = isMatchPrivate(match);
  const openLevel =
    match.skill_level ||
    match.skillLevel ||
    match.skill_level_min ||
    match.skillLevelMin ||
    "";
  const playerLimit = getMatchPlayerLimit(match);
  return {
    date: toDateInput(match.start_date_time || match.startDateTime),
    time: toTimeInput(match.start_date_time || match.startDateTime),
    location: match.location_text || match.location || match.locationText || "",
    latitude,
    longitude,
    matchFormat: match.match_format || match.format || "",
    level: privateMatch ? "" : openLevel,
    notes: match.notes || "",
    playerLimit: playerLimit ? String(playerLimit) : "",
  };
};

const MatchDetailsModal = ({
  isOpen,
  matchData,
  currentUser,
  onClose,
  onRequireSignIn,
  onMatchRefresh,
  onReloadMatch,
  onUpdateMatch,
  onToast,
  formatDateTime,
  formatMatchDateTime,
  onManageInvites,
  initialStatus,
  onViewPlayerProfile,
  openSuggestTime = false,
  // Opened from home's players row: start at the player list.
  focusPlayers = false,
  // The match page's header Share: told the share link and message once there is one (open
  // matches), null otherwise.
  onShareAvailable,
  // The page header's "•••" (host): told Edit and Cancel once the match can still be changed.
  onHostActions,
  // "page" renders the match as a full page (the /matches/:id route) instead of a modal.
  layout = "modal",
}) => {
  const isPageLayout = layout === "page";
  const playersSectionRef = useRef(null);
  const focusedPlayersRef = useRef(false);
  const normalizedInitialStatus = initialStatus || "details";
  const [status, setStatus] = useState(normalizedInitialStatus);
  const [joining, setJoining] = useState(false);
  const [removingParticipantId, setRemovingParticipantId] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [shareLink, setShareLink] = useState("");
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError, setShareError] = useState("");
  const [shareCopied, setShareCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState(DEFAULT_EDIT_FORM);
  const [editError, setEditError] = useState("");
  const [notifyPlayersOnEdit, setNotifyPlayersOnEdit] = useState(true);
  const [editSaving, setEditSaving] = useState(false);
  const [cancellingMatch, setCancellingMatch] = useState(false);
  const [decliningInvite, setDecliningInvite] = useState(false);
  const [waitlistAction, setWaitlistAction] = useState(null);
  const [waitlistOverride, setWaitlistOverride] = useState(null);
  const [recentLocations, setRecentLocations] = useState(() => loadStoredLocations());
  const [showSavedLocations, setShowSavedLocations] = useState(false);
  const [matchNotifications, setMatchNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notifySearch, setNotifySearch] = useState("");
  const [notifyResults, setNotifyResults] = useState([]);
  const [notifySelected, setNotifySelected] = useState([]);
  const [notifySending, setNotifySending] = useState(false);
  const [selectedSlotTime, setSelectedSlotTime] = useState("");
  const [selectedSlotLocationIndex, setSelectedSlotLocationIndex] = useState(0);
  const googleApiKey = import.meta.env.VITE_GOOGLE_API_KEY;
  const shareCopyTimeoutRef = useRef(null);

  useEffect(
    () => () => {
      if (shareCopyTimeoutRef.current) {
        clearTimeout(shareCopyTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    const syncRecentLocations = () => {
      setRecentLocations(loadStoredLocations());
    };

    syncRecentLocations();

    if (typeof window === "undefined") {
      return undefined;
    }

    window.addEventListener("storage", syncRecentLocations);
    window.addEventListener(RECENT_LOCATIONS_EVENT, syncRecentLocations);

    return () => {
      window.removeEventListener("storage", syncRecentLocations);
      window.removeEventListener(RECENT_LOCATIONS_EVENT, syncRecentLocations);
    };
  }, [loadStoredLocations]);

  useEffect(() => {
    if (!isEditing) {
      setShowSavedLocations(false);
    }
  }, [isEditing]);

  const match = matchData?.match || null;
  const viewerInvite = matchData?.viewerInvite || null;
  const unresolvedSinglesSlot = useMemo(() => isUnresolvedSinglesSlotMatch(match), [match]);
  const offeredSlotOptions = useMemo(() => buildOfferedSlotOptions(match || {}), [match]);
  const matchPrivacy = useMemo(() => getMatchPrivacy(match), [match]);
  const listingVisibility = useMemo(
    () => normalizeListingVisibility(deriveListingVisibility(match)),
    [match],
  );
  const isHiddenMatch = useMemo(() => {
    if (listingVisibility) {
      return listingVisibility === "link_only";
    }
    return isLinkOnlyVisibility(match);
  }, [listingVisibility, match]);
  const suggestedSkillLevel = useMemo(() => getSkillLevelDisplay(match), [match]);
  const genderDisplay = useMemo(() => getMatchGenderDisplay(match), [match]);
  const ballsDisplay = useMemo(() => getMatchBallsDisplay(match), [match]);
  const verifiedOnly = useMemo(() => getVerifiedOnlyFlag(match), [match]);
  const participants = useMemo(() => {
    if (Array.isArray(matchData?.participants)) {
      return uniqueParticipants(matchData.participants);
    }
    if (Array.isArray(match?.participants)) {
      return uniqueParticipants(match.participants);
    }
    return [];
  }, [matchData, match]);
  const invitees = useMemo(() => {
    if (Array.isArray(matchData?.invitees)) return matchData.invitees;
    if (Array.isArray(match?.invitees)) return match.invitees;
    return [];
  }, [matchData, match]);

  const normalizedInvitees = useMemo(
    () => uniqueInvitees(invitees),
    [invitees],
  );

  const viewerInviteToken = useMemo(() => {
    if (!viewerInvite || typeof viewerInvite !== "object") return null;
    const tokenCandidates = [
      viewerInvite.token,
      viewerInvite.invite_token,
      viewerInvite.inviteToken,
      viewerInvite.invitation_token,
      viewerInvite.invitationToken,
    ];
    for (const candidate of tokenCandidates) {
      if (!candidate) continue;
      const normalized = candidate.toString().trim();
      if (normalized) return normalized;
    }
    return null;
  }, [viewerInvite]);

  const viewerInviteStatus = useMemo(() => {
    if (!viewerInvite || typeof viewerInvite !== "object") return null;
    const statusCandidates = [
      viewerInvite.status,
      viewerInvite.invite_status,
      viewerInvite.inviteStatus,
      viewerInvite.invitation_status,
      viewerInvite.invitationStatus,
      viewerInvite.state,
    ];
    for (const candidate of statusCandidates) {
      if (candidate === undefined || candidate === null) continue;
      const normalized = candidate.toString().trim().toLowerCase();
      if (normalized) return normalized;
    }
    return null;
  }, [viewerInvite]);

  const inviteIsPending = useMemo(() => {
    if (!viewerInvite) return false;
    if (!viewerInviteStatus) return true;
    return ["pending", "invited", "requested", "waiting"].includes(
      viewerInviteStatus,
    );
  }, [viewerInvite, viewerInviteStatus]);

  const originalEditForm = useMemo(() => buildInitialEditForm(match), [match]);
  const availableMatchFormats = useMemo(
    () => ensureOptionPresent(MATCH_FORMAT_OPTIONS, originalEditForm.matchFormat),
    [originalEditForm.matchFormat],
  );
  const availableSkillLevels = useMemo(
    () => ensureOptionPresent(SKILL_LEVEL_OPTIONS, originalEditForm.level),
    [originalEditForm.level],
  );

  useEffect(() => {
    setEditForm(originalEditForm);
  }, [originalEditForm]);

  useEffect(() => {
    if (!isOpen) {
      setIsEditing(false);
      setEditError("");
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedSlotTime(offeredSlotOptions.times[0]?.value || "");
    setSelectedSlotLocationIndex(0);
  }, [match?.id, offeredSlotOptions.times, offeredSlotOptions.locations]);

  const hasEditChanges = useMemo(
    () => JSON.stringify(editForm) !== JSON.stringify(originalEditForm),
    [editForm, originalEditForm],
  );

  const scheduleChanged =
    originalEditForm.date !== editForm.date ||
    originalEditForm.time !== editForm.time ||
    originalEditForm.location.trim() !== editForm.location.trim();

  const hostParticipant = useMemo(() => {
    if (!match?.host_id) return null;
    return (
      participants.find((participant) =>
        participantMatchesMember(participant, match.host_id),
      ) || null
    );
  }, [match?.host_id, participants]);

  const hostProfile = match?.host_profile || hostParticipant?.profile || null;
  const hostName =
    hostProfile?.full_name ||
    hostProfile?.fullName ||
    match?.host_name ||
    hostParticipant?.profile?.name ||
    "Match Organizer";

  const hostAvatar =
    getProfileImageFromSource(hostProfile) ||
    getParticipantProfileImage(hostParticipant) ||
    getProfileImageFromSource(match) ||
    null;

  const committedParticipants = useMemo(
    () => uniqueActiveParticipants(participants),
    [participants],
  );

  const acceptedInvitees = useMemo(
    () => uniqueAcceptedInvitees(invitees),
    [invitees],
  );

  const pendingInvitees = useMemo(() => {
    if (normalizedInvitees.length === 0) return [];
    return normalizedInvitees.filter((invite) => {
      if (!invite || typeof invite !== "object") return false;
      const status = getInviteStatus(invite);
      if (!isInviteAwaitingResponse(status)) {
        return false;
      }
      if (isPlaceholderInviteStatus(status)) {
        return false;
      }
      if (
        committedParticipants.some((participant) =>
          inviteMatchesParticipant(invite, participant),
        )
      ) {
        return false;
      }
      return true;
    });
  }, [committedParticipants, normalizedInvitees]);

  // "Invited · waiting for reply" under Who's playing: everyone still pending, by name, with
  // or without a phone or email on file (pendingInvitesList needs one for its contact buttons).
  const invitedRows = useMemo(() => {
    const seen = new Set();
    return pendingInvitees.reduce((rows, invite, index) => {
      const name = getInviteDisplayName(invite, null)?.trim();
      if (!name || isPlaceholderInviteName(name)) return rows;
      const key = getInviteIdentity(invite) || `invited-${index}`;
      if (seen.has(key)) return rows;
      seen.add(key);
      rows.push({ key, name, avatar: getInviteAvatar(invite) });
      return rows;
    }, []);
  }, [pendingInvitees]);

  const declinedInvitees = useMemo(() => {
    if (normalizedInvitees.length === 0) return [];
    return normalizedInvitees.filter((invite) => {
      if (!invite || typeof invite !== "object") return false;
      const status = getInviteStatus(invite);
      if (!isInviteDeclined(status)) {
        return false;
      }
      if (isPlaceholderInviteStatus(status)) {
        return false;
      }
      if (
        committedParticipants.some((participant) =>
          inviteMatchesParticipant(invite, participant),
        )
      ) {
        return false;
      }
      return true;
    });
  }, [committedParticipants, normalizedInvitees]);

  const capacityInfo = useMemo(() => {
    if (!match?.capacity || typeof match.capacity !== "object") return null;
    return match.capacity;
  }, [match?.capacity]);

  const numericPlayerLimit = useMemo(
    () => getMatchPlayerLimit(match),
    [match],
  );

  const fallbackCommitted = countUniqueMatchOccupants(participants, invitees);

  const committedCount = useMemo(() => {
    if (!capacityInfo) return fallbackCommitted;
    const confirmed = Number(capacityInfo.confirmed);
    if (Number.isFinite(confirmed) && confirmed >= 0) {
      return confirmed;
    }
    return fallbackCommitted;
  }, [capacityInfo, fallbackCommitted]);

  const capacityLimit = useMemo(() => {
    if (capacityInfo) {
      const limit = Number(capacityInfo.limit ?? capacityInfo.max ?? capacityInfo.capacity);
      if (Number.isFinite(limit) && limit > 0) {
        return limit;
      }
    }
    return numericPlayerLimit;
  }, [capacityInfo, numericPlayerLimit]);

  const remainingSpots = useMemo(() => {
    if (capacityInfo && capacityInfo.open !== undefined && capacityInfo.open !== null) {
      const open = Number(capacityInfo.open);
      if (Number.isFinite(open)) {
        return Math.max(open, 0);
      }
    }
    if (capacityLimit === null) return null;
    if (!Number.isFinite(capacityLimit)) return null;
    return Math.max(capacityLimit - committedCount, 0);
  }, [capacityInfo, capacityLimit, committedCount]);

  const memberIdentities = useMemo(
    () => collectMemberIds(currentUser),
    [currentUser],
  );

  const isHost =
    memberIdentities.length > 0
      ? memberIsMatchHost(currentUser, match, memberIdentities)
      : false;
  const isParticipant = committedParticipants.some((participant) =>
    participantMatchesMember(participant, memberIdentities),
  );
  const hasAcceptedInvite = acceptedInvitees.some((invite) =>
    participantMatchesMember(invite, memberIdentities),
  );

  const metadataIndicatesJoined = useMemo(() => {
    if (memberIdentities.length === 0) return false;
    const identityMatchesCurrentUser = (value) =>
      memberIdentities.some((id) => idsMatch(value, id));

    const sources = [matchData, matchData?.match, match];
    const truthyStatuses = new Set([
      "joined",
      "accepted",
      "confirmed",
      "on_roster",
      "on-roster",
    ]);

    for (const source of sources) {
      if (!source || typeof source !== "object") continue;

      const idCandidates = [
        source.joined_player_id,
        source.joinedPlayerId,
        source.joined_by_player_id,
        source.joinedByPlayerId,
        source.joined_member_id,
        source.joinedMemberId,
        source.joined_user_id,
        source.joinedUserId,
        source.joined_participant_id,
        source.joinedParticipantId,
        source.participant_id,
        source.participantId,
      ];
      if (idCandidates.some(identityMatchesCurrentUser)) {
        return true;
      }

      const booleanCandidates = [
        source.is_joined,
        source.isJoined,
        source.joined,
        source.has_joined,
        source.hasJoined,
      ];
      if (booleanCandidates.some((value) => value === true)) {
        return true;
      }

      const statusCandidates = [
        source.joined_status,
        source.joinedStatus,
        source.join_status,
        source.joinStatus,
        source.player_status,
        source.playerStatus,
      ];
      if (
        statusCandidates.some((value) => {
          if (value === undefined || value === null) return false;
          const normalized = value.toString().trim().toLowerCase();
          return normalized && truthyStatuses.has(normalized);
        })
      ) {
        return true;
      }
    }

    return false;
  }, [match, matchData, memberIdentities]);

  const isJoined = useMemo(
    () => isHost || isParticipant || hasAcceptedInvite || metadataIndicatesJoined,
    [hasAcceptedInvite, isHost, isParticipant, metadataIndicatesJoined],
  );

  const isArchived = match?.status === "archived";
  const isCancelled = match?.status === "cancelled";
  const isUpcoming = match?.status === "upcoming" || match?.status === "open";
  const isPrivate = matchPrivacy === "private";
  const isOpenMatch = !isPrivate;
  const isFull = useMemo(() => {
    if (unresolvedSinglesSlot) return false;
    if (capacityInfo && typeof capacityInfo.isFull === "boolean") {
      return capacityInfo.isFull;
    }
    if (remainingSpots === null) return false;
    return remainingSpots === 0;
  }, [capacityInfo, remainingSpots, unresolvedSinglesSlot]);
  const matchId = match?.id ?? null;
  const canManageInvites = Boolean(onManageInvites) && isHost && matchId;
  const canLeaveMatch = isJoined && !isHost && !isArchived && !isCancelled;

  // The join response carries the player's new standing; it stands in until
  // the reloaded match payload arrives and replaces it.
  useEffect(() => {
    setWaitlistOverride(null);
  }, [match]);

  const waitlistState = useMemo(
    () =>
      getMatchWaitlistState({
        waitlist: readMatchWaitlist(
          waitlistOverride ? { ...match, ...waitlistOverride } : match,
        ),
        isFull,
        isHost,
        isJoined,
        // A filled singles match reads "confirmed" and is still waited on.
        isActive:
          !isArchived &&
          !isCancelled &&
          (isUpcoming || match?.status === "confirmed"),
        hasAccess: isOpenMatch || Boolean(viewerInvite),
      }),
    [
      isArchived,
      isCancelled,
      isFull,
      isHost,
      isJoined,
      isOpenMatch,
      isUpcoming,
      match,
      viewerInvite,
      waitlistOverride,
    ],
  );
  const waitlistEntries = useMemo(
    () =>
      (waitlistState.entries || []).map((entry, index) => {
        const profile = entry?.profile || {};
        const playerId = getParticipantPlayerId(entry);
        const joinedOn = formatInviteDate(entry?.created_at ?? entry?.createdAt);
        return {
          key: playerId ?? `waitlist-${index}`,
          playerId,
          name:
            profile.full_name ||
            profile.fullName ||
            entry?.full_name ||
            entry?.name ||
            (playerId ? `Player ${playerId}` : `Player ${index + 1}`),
          avatar: getParticipantProfileImage(entry),
          rating: playerRatingLabel(profile),
          joinedLabel: joinedOn ? `Joined ${joinedOn}` : "",
        };
      }),
    [waitlistState.entries],
  );

  const handleManageInvites = useCallback(() => {
    if (!canManageInvites || !matchId) return;
    onManageInvites(matchId);
  }, [canManageInvites, matchId, onManageInvites]);

  const normalizePlayerId = useCallback(
    (player) => Number(player?.user_id ?? player?.player_id ?? player?.playerId ?? player?.id),
    [],
  );

  const loadMatchNotifications = useCallback(async () => {
    if (!matchId || !isHost || !isOpenMatch) {
      setMatchNotifications([]);
      return;
    }
    try {
      setNotificationsLoading(true);
      const data = await listMatchNotifications(matchId);
      setMatchNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
    } catch (error) {
      console.error("Failed to load match notifications", error);
      setMatchNotifications([]);
    } finally {
      setNotificationsLoading(false);
    }
  }, [isHost, isOpenMatch, matchId]);

  useEffect(() => {
    loadMatchNotifications();
  }, [loadMatchNotifications]);

  useEffect(() => {
    if (!isOpen || !isHost || !isOpenMatch) return undefined;
    const query = notifySearch.trim();
    if (query.length < 2) {
      setNotifyResults([]);
      return undefined;
    }

    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const data = await searchPlayers({ search: query, perPage: 8 });
        if (cancelled) return;
        const selectedIds = new Set(notifySelected.map(normalizePlayerId));
        const notifiedIds = new Set(
          matchNotifications.map((item) => Number(item.player_id)),
        );
        const participantIds = new Set(
          participants.map((item) => Number(item.player_id ?? item.playerId)),
        );
        const players = (Array.isArray(data?.players) ? data.players : []).filter((player) => {
          const id = normalizePlayerId(player);
          return (
            Number.isFinite(id) &&
            !selectedIds.has(id) &&
            !notifiedIds.has(id) &&
            !participantIds.has(id)
          );
        });
        setNotifyResults(players);
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to search players to notify", error);
          setNotifyResults([]);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [
    isHost,
    isOpen,
    isOpenMatch,
    matchNotifications,
    normalizePlayerId,
    notifySearch,
    notifySelected,
    participants,
  ]);

  const handleAddNotifyPlayer = useCallback(
    (player) => {
      const id = normalizePlayerId(player);
      if (!Number.isFinite(id)) return;
      setNotifySelected((prev) => {
        if (prev.some((item) => normalizePlayerId(item) === id)) return prev;
        return [...prev, player];
      });
      setNotifySearch("");
      setNotifyResults([]);
    },
    [normalizePlayerId],
  );

  const handleSendNotifications = useCallback(async () => {
    if (!matchId || notifySelected.length === 0) return;
    const playerIds = notifySelected
      .map(normalizePlayerId)
      .filter((id) => Number.isFinite(id));
    if (!playerIds.length) return;
    try {
      setNotifySending(true);
      const response = await notifyMatchPlayers(matchId, { playerIds });
      setNotifySelected([]);
      setNotifySearch("");
      setNotifyResults([]);
      setMatchNotifications(Array.isArray(response?.notifications) ? response.notifications : []);
      onToast?.(response?.message || `Notified ${playerIds.length} player(s).`);
      onMatchRefresh?.();
    } catch (error) {
      console.error(error);
      onToast?.(
        error?.response?.data?.message ||
          error?.response?.data?.error ||
          error?.message ||
          "Failed to notify players",
        "error",
      );
    } finally {
      setNotifySending(false);
    }
  }, [matchId, normalizePlayerId, notifySelected, onMatchRefresh, onToast]);

  const handleDeleteNotification = useCallback(
    async (notificationId) => {
      if (!matchId || !notificationId) return;
      try {
        await deleteMatchNotification(matchId, notificationId);
        setMatchNotifications((prev) =>
          prev.filter((item) => Number(item.id) !== Number(notificationId)),
        );
      } catch (error) {
        console.error(error);
        onToast?.("Failed to remove notification", "error");
      }
    },
    [matchId, onToast],
  );

  useEffect(() => {
    if ((!isHost || isArchived || isCancelled) && isEditing) {
      setIsEditing(false);
    }
  }, [isHost, isArchived, isCancelled, isEditing]);

  const requestShareLink = useCallback(
    async ({ silent = false, signal } = {}) => {
      if (!match?.id || !isOpenMatch) return;
      setShareLoading(true);
      setShareError("");
      setShareCopied(false);
      try {
        const { shareUrl } = await getShareLink(match.id);
        if (signal?.aborted) return;
        setShareLink(shareUrl || "");
      } catch (error) {
        if (signal?.aborted) return;
        console.error(error);
        setShareLink("");
        const message =
          error?.response?.data?.message ||
          "We couldn't generate a share link. Try again.";
        setShareError(message);
        if (!silent) {
          onToast?.(message, "error");
        }
      } finally {
        if (!signal?.aborted) {
          setShareLoading(false);
        }
      }
    },
    [isOpenMatch, match?.id, onToast],
  );

  useEffect(() => {
    if (!isOpen || !isOpenMatch || !match?.id) {
      setShareLink("");
      setShareError("");
      setShareLoading(false);
      setShareCopied(false);
      return undefined;
    }

    const controller = new AbortController();
    requestShareLink({ silent: true, signal: controller.signal });

    return () => {
      controller.abort();
    };
  }, [isOpen, isOpenMatch, match?.id, requestShareLink]);

  useEffect(() => {
    if (!isOpen) {
      setStatus(normalizedInitialStatus);
      setJoining(false);
      setLeaving(false);
      setDecliningInvite(false);
      return;
    }
    if (initialStatus && status === initialStatus) return;
    if (isJoined) {
      if (isOpenMatch && !isHost) {
        setStatus("success");
      } else {
        setStatus("alreadyJoined");
      }
    } else if (isFull) {
      setStatus("full");
    } else {
      setStatus("details");
    }
  }, [
    initialStatus,
    isFull,
    isHost,
    isJoined,
    isOpen,
    isOpenMatch,
    normalizedInitialStatus,
    status,
  ]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const startDate = safeDate(match?.start_date_time || match?.startDateTime);

  const fallbackDurationMinutes = useMemo(() => {
    const candidates = [
      match?.duration_minutes,
      match?.durationMinutes,
      match?.duration,
    ];
    if (match?.duration_hours !== undefined && match?.duration_hours !== null) {
      const hours = Number(match.duration_hours);
      if (Number.isFinite(hours)) {
        candidates.push(hours * 60);
      }
    }
    for (const candidate of candidates) {
      const numeric = Number(candidate);
      if (Number.isFinite(numeric) && numeric > 0) {
        return numeric;
      }
    }
    return DEFAULT_EVENT_DURATION_MINUTES;
  }, [match?.duration, match?.durationMinutes, match?.duration_hours, match?.duration_minutes]);

  const endDate = ensureEventEnd(
    startDate,
    safeDate(match?.end_date_time || match?.endDateTime),
    fallbackDurationMinutes,
  );

  const eventDetails = startDate
    ? {
        title: match.title || match.name || `Tennis Match - ${match.match_format || match.format || "Play"}`,
        description: buildMatchDescription({ match, hostName }),
        location: match.location_text || match.location || match.locationText || "",
        start: startDate,
        end: endDate || startDate,
      }
    : null;

  const shareDateTimeLabel = useMemo(() => {
    if (!startDate) return null;
    const formatter = formatMatchDateTime || formatMatchDateTimeForDisplay;
    return formatter
      ? formatter(match)
      : formatDateTime
        ? formatDateTime(startDate)
        : startDate.toLocaleString();
  }, [formatDateTime, formatMatchDateTime, match, startDate]);

  const headerDateTimeLabel = useMemo(() => {
    if (!startDate) return "";
    const formatter = formatMatchDateTime || formatMatchDateTimeForDisplay;
    return formatter
      ? formatter(match)
      : formatDateTime
        ? formatDateTime(startDate)
        : startDate.toLocaleString();
  }, [formatDateTime, formatMatchDateTime, match, startDate]);

  const shareMatchLabel = useMemo(
    () => match?.match_format || match?.format || "Tennis match",
    [match?.format, match?.match_format],
  );

  const shareMessage = useMemo(() => {
    if (!isOpenMatch) return "";
    const parts = [`Join me for a ${shareMatchLabel}!`];
    if (shareDateTimeLabel) parts.push(`When: ${shareDateTimeLabel}`);
    if (match?.location_text || match?.location) {
      parts.push(`Where: ${match.location_text || match.location}`);
    }
    if (hostName) parts.push(`Host: ${hostName}`);
    if (Number.isFinite(remainingSpots) && remainingSpots > 0) {
      parts.push(`Spots remaining: ${remainingSpots}`);
    }
    if (shareLink) parts.push(`Join here: ${shareLink}`);
    return parts.join("\n");
  }, [
    hostName,
    isOpenMatch,
    match?.location,
    match?.location_text,
    remainingSpots,
    shareDateTimeLabel,
    shareLink,
    shareMatchLabel,
  ]);

  const shareEmailSubject = useMemo(() => {
    const base = shareMatchLabel || "Tennis Match";
    if (!shareDateTimeLabel) return `${base} Invite`;
    return `${base} – ${shareDateTimeLabel}`;
  }, [shareDateTimeLabel, shareMatchLabel]);

  const shareLinkReady = !!shareLink && !shareLoading;

  // The match page's header Share gets the same link and words as Copy share link.
  const shareTitle = shareMatchLabel;
  useEffect(() => {
    if (!onShareAvailable) return undefined;
    onShareAvailable(isOpen && shareLinkReady ? { url: shareLink, text: shareMessage, title: shareTitle } : null);
    return undefined;
  }, [isOpen, onShareAvailable, shareLink, shareLinkReady, shareMessage, shareTitle]);

  const handleEditFieldChange = (field, value) => {
    setEditForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditPlayerLimitChange = useCallback((value) => {
    const sanitized = typeof value === "string" ? value.replace(/[^0-9]/g, "") : "";
    setEditForm((prev) => ({ ...prev, playerLimit: sanitized }));
  }, []);

  const handleEditLocationChange = useCallback((value) => {
    setEditForm((prev) => ({
      ...prev,
      location: value,
      latitude: null,
      longitude: null,
    }));
  }, []);

  const handleEditLocationSelect = useCallback((place) => {
    if (!place) return;
    setEditForm((prev) => {
      const placeName = typeof place?.name === "string" ? place.name.trim() : "";
      const formattedAddress =
        typeof place?.formatted_address === "string"
          ? place.formatted_address.trim()
          : "";
      const locationLabel = placeName || formattedAddress || prev.location || "";
      const lat = place?.geometry?.location?.lat?.();
      const lng = place?.geometry?.location?.lng?.();
      return {
        ...prev,
        location: locationLabel || prev.location,
        latitude: typeof lat === "number" ? lat : prev.latitude,
        longitude: typeof lng === "number" ? lng : prev.longitude,
      };
    });
  }, []);

  const handleApplySavedLocation = useCallback(
    (entry) => {
      if (!entry?.label) return;
      setEditForm((prev) => ({
        ...prev,
        location: entry.label,
        latitude:
          typeof entry.latitude === "number" ? entry.latitude : prev.latitude,
        longitude:
          typeof entry.longitude === "number" ? entry.longitude : prev.longitude,
      }));
      setShowSavedLocations(false);
    },
    [setEditForm, setShowSavedLocations],
  );

  const handleStartEdit = () => {
    if (!isHost || isArchived || isCancelled) return;
    setEditError("");
    setNotifyPlayersOnEdit(true);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setEditForm(originalEditForm);
    setEditError("");
    setIsEditing(false);
  };

  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [messageAllOpen, setMessageAllOpen] = useState(false);
  // "Fill your match" (the page, host): which way, the invite search, and the open panels.
  const [fillTab, setFillTab] = useState("invite");
  const [inviteQuery, setInviteQuery] = useState("");
  const [inviteResults, setInviteResults] = useState([]);
  const [addWithoutAskingOpen, setAddWithoutAskingOpen] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [phoneInviting, setPhoneInviting] = useState(false);
  useEffect(() => {
    const query = inviteQuery.trim();
    if (query.length < 2 || phoneFromQuery(query)) {
      setInviteResults([]);
      return undefined;
    }
    let cancelled = false;
    const timeout = setTimeout(async () => {
      try {
        const data = await searchPlayers({ search: query, perPage: 8 });
        const list = Array.isArray(data?.players) ? data.players : Array.isArray(data) ? data : [];
        if (!cancelled) setInviteResults(list);
      } catch {
        if (!cancelled) setInviteResults([]);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [inviteQuery]);
  const handleCancelMatch = async ({ confirmed = false } = {}) => {
    if (!match?.id || !isHost || isArchived || isCancelled) {
      return;
    }
    // The page asks with its own sheet; the modal keeps the browser's confirm.
    if (!confirmed) {
      if (isPageLayout) {
        setConfirmCancelOpen(true);
        return;
      }
      if (!window.confirm("Cancel this match? We'll notify your players and remove it from match listings.")) return;
    }
    setConfirmCancelOpen(false);
    try {
      setCancellingMatch(true);
      await cancelMatch(match.id);
      onToast?.("Match cancelled");
      setIsEditing(false);
      setEditError("");
      await onMatchRefresh?.();
      if (onReloadMatch && onUpdateMatch) {
        const updated = await onReloadMatch(match.id, { includeArchived: true });
        if (updated) {
          onUpdateMatch(updated);
        }
      } else if (onUpdateMatch) {
        onUpdateMatch((prev) => {
          if (!prev) return prev;
          const nextMatch = {
            ...(prev.match || {}),
            status: "cancelled",
          };
          return { ...prev, match: nextMatch };
        });
      }
    } catch (error) {
      if (isMatchArchivedError(error)) {
        onToast?.("This match has been archived and can't be cancelled.", "error");
      } else {
        const message =
          error?.response?.data?.message ||
          error?.message ||
          "We couldn't cancel the match.";
        onToast?.(message, "error");
      }
    } finally {
      setCancellingMatch(false);
    }
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    if (!match?.id) return;
    setEditError("");
    const trimmedLocation = editForm.location.trim();
    if (!editForm.date || !editForm.time || !trimmedLocation) {
      setEditError("Date, time, and location are required.");
      return;
    }
    const isoDate = combineDateTime(editForm.date, editForm.time);
    if (!isoDate) {
      setEditError("Please provide a valid date and time.");
      return;
    }
    if (scheduleChanged && notifyPlayersOnEdit) {
      const confirmed = window.confirm(
        "Changing the schedule will notify players. Continue?",
      );
      if (!confirmed) return;
    }

    const matchFormat = editForm.matchFormat?.trim?.() ?? "";
    if (matchFormat && !isValidOptionValue(availableMatchFormats, matchFormat)) {
      setEditError("Select a valid match format.");
      return;
    }

    const level = editForm.level?.trim?.() ?? "";
    if (isOpenMatch && level && !isValidOptionValue(availableSkillLevels, level)) {
      setEditError("Select a valid level.");
      return;
    }

    const notes = editForm.notes.trim();
    const latitude = parseCoordinate(editForm.latitude);
    const longitude = parseCoordinate(editForm.longitude);

    const skillLevel = isOpenMatch ? level : "";
    const previousPlayerLimitValue = parsePlayerLimit(
      originalEditForm.playerLimit,
    );
    let playerLimitValue;
    if (isOpenMatch) {
      const parsedLimit = parsePlayerLimit(editForm.playerLimit);
      if (parsedLimit === null) {
        setEditError(
          `Set a player limit between ${PLAYER_LIMIT_MIN} and ${PLAYER_LIMIT_MAX} players.`,
        );
        return;
      }
      if (
        parsedLimit < PLAYER_LIMIT_MIN ||
        parsedLimit > PLAYER_LIMIT_MAX
      ) {
        setEditError(
          `Player limit must be between ${PLAYER_LIMIT_MIN} and ${PLAYER_LIMIT_MAX} players.`,
        );
        return;
      }
      if (
        Number.isFinite(committedCount) &&
        parsedLimit < Number(committedCount)
      ) {
        setEditError(
          `Player limit can't be less than the ${committedCount} players already confirmed.`,
        );
        return;
      }
      playerLimitValue = parsedLimit;
    }

    const payload = buildMatchUpdatePayload({
      startDateTime: isoDate,
      locationText: trimmedLocation,
      matchFormat,
      previousMatchFormat: originalEditForm.matchFormat,
      notes,
      isOpenMatch,
      skillLevel,
      previousSkillLevel: isOpenMatch ? originalEditForm.level : "",
      latitude,
      longitude,
      previousLatitude: originalEditForm.latitude,
      previousLongitude: originalEditForm.longitude,
      playerLimit: isOpenMatch ? playerLimitValue : undefined,
      previousPlayerLimit: isOpenMatch ? previousPlayerLimitValue : undefined,
    });

    if (!notifyPlayersOnEdit) {
      payload.notify_players = false;
    }

    try {
      setEditSaving(true);
      await updateMatch(match.id, payload);
      onToast?.(
        notifyPlayersOnEdit ? "Match updated" : "Match updated. Players weren't notified.",
      );
      const updatedRecent = persistRecentLocation(
        trimmedLocation,
        latitude,
        longitude,
      );
      setRecentLocations(updatedRecent);
      setIsEditing(false);
      await onMatchRefresh?.();
      if (onReloadMatch && onUpdateMatch) {
        const updated = await onReloadMatch(match.id, { includeArchived: false });
        if (updated) {
          onUpdateMatch(updated);
        }
      } else if (onUpdateMatch) {
        onUpdateMatch((prev) => {
          if (!prev) return prev;
          const nextMatch = {
            ...(prev.match || {}),
            start_date_time: isoDate,
            startDateTime: isoDate,
            location_text: trimmedLocation,
            locationText: trimmedLocation,
            location: trimmedLocation,
            match_format: matchFormat || null,
            format: matchFormat || null,
          };
          if (latitude !== null) {
            nextMatch.latitude = latitude;
          }
          if (longitude !== null) {
            nextMatch.longitude = longitude;
          }
          if (isOpenMatch) {
            nextMatch.skill_level = skillLevel || null;
            nextMatch.skill_level_min = skillLevel || null;
            nextMatch.skillLevel = skillLevel || null;
            nextMatch.notes = notes || null;
            if (playerLimitValue !== undefined) {
              const limitValue = playerLimitValue ?? null;
              nextMatch.player_limit = limitValue;
              nextMatch.playerLimit = limitValue;
              nextMatch.player_count = limitValue;
              nextMatch.match_player_limit = limitValue;
              if (
                nextMatch.capacity &&
                typeof nextMatch.capacity === "object"
              ) {
                nextMatch.capacity = {
                  ...nextMatch.capacity,
                  limit: limitValue,
                  max: limitValue,
                  capacity: limitValue,
                };
              }
            }
          }
          return { ...prev, match: nextMatch };
        });
      }
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "We couldn't update the match.";
      setEditError(message);
      onToast?.(message, "error");
    } finally {
      setEditSaving(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareLinkReady) return;
    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(shareLink);
      setShareCopied(true);
      onToast?.("Share link copied!");
      if (shareCopyTimeoutRef.current) {
        clearTimeout(shareCopyTimeoutRef.current);
      }
      shareCopyTimeoutRef.current = setTimeout(() => {
        setShareCopied(false);
        shareCopyTimeoutRef.current = null;
      }, 2000);
    } catch (error) {
      console.error(error);
      setShareCopied(false);
      onToast?.("We couldn't copy the link", "error");
    }
  };

  const handleShareSms = () => {
    if (!shareLinkReady) return;
    const body = encodeURIComponent(shareMessage);
    const url = `sms:?&body=${body}`;
    onToast?.("Opening messages...");
    window.location.href = url;
  };

  const handleShareWhatsApp = () => {
    if (!shareLinkReady) return;
    const text = encodeURIComponent(shareMessage);
    const url = `https://wa.me/?text=${text}`;
    onToast?.("Opening WhatsApp...");
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleShareEmail = () => {
    if (!shareLinkReady) return;
    const subject = encodeURIComponent(shareEmailSubject);
    const body = encodeURIComponent(shareMessage);
    const url = `mailto:?subject=${subject}&body=${body}`;
    onToast?.("Opening email...");
    window.location.href = url;
  };

  const handleRefreshShareLink = () => {
    if (shareLoading || !isOpenMatch || !match?.id) return;
    requestShareLink({ silent: false });
  };

  const handlePlayerProfileClick = useCallback(
    (player) => {
      if (!player) return;
      if (typeof onViewPlayerProfile === "function") {
        onViewPlayerProfile(player);
        return;
      }
      if (!player.profileUrl) return;
      try {
        window.open(player.profileUrl, "_blank", "noopener,noreferrer");
      } catch (error) {
        console.error(error);
      }
    },
    [onViewPlayerProfile],
  );

  const matchDistanceLabel = useMemo(
    () =>
      distanceLabel(
        match?.distance_miles ?? match?.distanceMiles ?? match?.distance,
      ),
    [match?.distance, match?.distanceMiles, match?.distance_miles],
  );

  const playersList = useMemo(() => {
    return committedParticipants.map((participant, index) => {
      const profile = participant.profile || {};
      const playerId = getParticipantPlayerId(participant);
      const id = getParticipantIdentity(participant, `participant-${index}`);
      const avatar = getParticipantProfileImage(participant);
      const profileUrl = getParticipantProfileUrl(participant, playerId);
      const phoneRaw = getParticipantPhone(participant);
      const phoneDigits = getPhoneDigits(phoneRaw);
      const phoneDisplay = phoneDigits
        ? formatPhoneDisplay(phoneRaw) || phoneDigits
        : "";
      const phoneHref = phoneContactHref(phoneRaw);
      return {
        id,
        playerId,
        name:
          profile.full_name ||
          profile.fullName ||
          profile.preferred_name ||
          profile.preferredName ||
          participant.full_name ||
          participant.fullName ||
          profile.name ||
          participant.name ||
          (playerId ? `Player ${playerId}` : `Player ${index + 1}`),
        avatar,
        isHost: match?.host_id ? idsMatch(playerId, match.host_id) : false,
        rating: playerRatingLabel(profile, participant.rating),
        profileUrl,
        phoneDisplay,
        phoneHref,
        // Their answer to the day-before "Still on?" text: "yes", "waiting" or null (not asked).
        stillOn: participant.still_on || null,
        participant,
      };
    });
  }, [committedParticipants, match?.host_id]);

  const openSpotCount = useMemo(() => {
    if (typeof remainingSpots !== "number") return 0;
    if (!Number.isFinite(remainingSpots)) return 0;
    return Math.max(remainingSpots, 0);
  }, [remainingSpots]);

  const participantPhoneRecipients = useMemo(() => {
    if (!isHost) return [];
    const seen = new Set();
    return committedParticipants.reduce((numbers, participant) => {
      if (!participant) return numbers;
      if (match?.host_id && participantMatchesMember(participant, match.host_id)) {
        return numbers;
      }
      const phoneRaw = getParticipantPhone(participant);
      const normalized = normalizePhoneValue(phoneRaw);
      if (!normalized || seen.has(normalized)) {
        return numbers;
      }
      seen.add(normalized);
      numbers.push(normalized);
      return numbers;
    }, []);
  }, [committedParticipants, isHost, match?.host_id]);

  const canMessageParticipants = participantPhoneRecipients.length > 0;
  const messageParticipantsDescription = canMessageParticipants
    ? participantPhoneRecipients.length === 1
      ? "Start a group text with the confirmed player."
      : "Start a group text with your confirmed players."
    : "Add player phone numbers to enable group texts.";

  const pendingInvitesList = useMemo(() => {
    if (pendingInvitees.length === 0) return [];
    const seen = new Set();
    return pendingInvitees.reduce((list, invite, index) => {
      if (!invite || typeof invite !== "object") {
        return list;
      }
      if (
        invite.placeholder === true ||
        invite.is_placeholder === true ||
        invite.isPlaceholder === true ||
        invite.placeholder_invite === true ||
        invite.placeholderInvite === true ||
        invite.is_open === true ||
        invite.isOpen === true
      ) {
        return list;
      }
      const explicitName = getInviteDisplayName(invite, null);
      const name = explicitName ? explicitName.trim() : "";
      if (!name || isPlaceholderInviteName(name)) {
        return list;
      }
      const phoneRaw = getInvitePhone(invite);
      const phoneDigits = getPhoneDigits(phoneRaw);
      const email = getInviteEmail(invite);
      if (!phoneDigits && !email) {
        return list;
      }
      const phoneDisplay = phoneDigits
        ? formatPhoneDisplay(phoneDigits) || phoneDigits
        : "";
      const phone = phoneDisplay || null;
      const contactHref = phoneDigits
        ? `tel:${normalizePhoneValue(phoneRaw) || phoneDigits}`
        : email
          ? `mailto:${email}`
          : null;
      const contactDisplay = (() => {
        if (phone) return { label: phone, type: "phone" };
        if (email) return { label: email, type: "email" };
        return null;
      })();
      const identity = getInviteIdentity(invite);
      const normalizedExplicitName = explicitName
        ? (() => {
            const trimmed = explicitName.trim();
            if (!trimmed) return null;
            if (/^invited player/i.test(trimmed)) return null;
            return trimmed.toLowerCase();
          })()
        : null;
      const identityCandidates = [
        phoneDigits ? `phone:${phoneDigits}` : null,
        email ? `email:${email.toLowerCase()}` : null,
        identity ? `identity:${identity}` : null,
        normalizedExplicitName ? `name:${normalizedExplicitName}` : null,
      ].filter(Boolean);

      if (identityCandidates.length === 0) {
        return list;
      }

      if (identityCandidates.some((candidate) => seen.has(candidate))) {
        return list;
      }

      identityCandidates.forEach((candidate) => seen.add(candidate));

      const key =
        identity ?? identityCandidates[0] ?? `pending-invite-${index}`;

      list.push({
        key,
        name,
        phone,
        contactDisplay,
        contactHref,
        avatar: getInviteAvatar(invite),
      });
      return list;
    }, []);
  }, [pendingInvitees]);

  const declinedInvitesList = useMemo(() => {
    if (declinedInvitees.length === 0) return [];
    const seen = new Set();
    return declinedInvitees.reduce((list, invite, index) => {
      if (!invite || typeof invite !== "object") {
        return list;
      }
      if (
        invite.placeholder === true ||
        invite.is_placeholder === true ||
        invite.isPlaceholder === true ||
        invite.placeholder_invite === true ||
        invite.placeholderInvite === true ||
        invite.is_open === true ||
        invite.isOpen === true
      ) {
        return list;
      }
      const explicitName = getInviteDisplayName(invite, null);
      const name = explicitName ? explicitName.trim() : "";
      if (!name || isPlaceholderInviteName(name)) {
        return list;
      }
      const phoneRaw = getInvitePhone(invite);
      const phoneDigits = getPhoneDigits(phoneRaw);
      const email = getInviteEmail(invite);
      const phoneDisplay = phoneDigits
        ? formatPhoneDisplay(phoneDigits) || phoneDigits
        : "";
      const phone = phoneDisplay || null;
      const phoneHref = phoneDigits
        ? `tel:${normalizePhoneValue(phoneRaw) || phoneDigits}`
        : null;
      const identity = getInviteIdentity(invite);
      const normalizedExplicitName = explicitName
        ? (() => {
            const trimmed = explicitName.trim();
            if (!trimmed) return null;
            if (/^invited player/i.test(trimmed)) return null;
            return trimmed.toLowerCase();
          })()
        : null;
      const identityCandidates = [
        phoneDigits ? `phone:${phoneDigits}` : null,
        email ? `email:${email.toLowerCase()}` : null,
        identity ? `identity:${identity}` : null,
        normalizedExplicitName ? `name:${normalizedExplicitName}` : null,
      ].filter(Boolean);

      if (identityCandidates.length === 0) {
        identityCandidates.push(`declined-invite:${index}:${name.toLowerCase()}`);
      }

      if (identityCandidates.some((candidate) => seen.has(candidate))) {
        return list;
      }

      identityCandidates.forEach((candidate) => seen.add(candidate));

      const declinedDate = formatInviteDate(getInviteDeclinedAt(invite));
      const key =
        identity ?? identityCandidates[0] ?? `declined-invite-${index}`;

      list.push({
        key,
        name,
        phone,
        phoneHref,
        declinedDate,
      });
      return list;
    }, []);
  }, [declinedInvitees]);

  // Page layout, host only: players they could invite and lessons they could book instead,
  // for an upcoming match that isn't full.
  const showFillSuggestions =
    isPageLayout &&
    isHost &&
    Boolean(matchId) &&
    !isArchived &&
    !isCancelled &&
    match?.status !== "draft" &&
    Boolean(startDate) &&
    startDate.getTime() > Date.now() &&
    (remainingSpots === null || remainingSpots > 0);
  const [suggestedPlayers, setSuggestedPlayers] = useState([]);
  const [invitingPlayerId, setInvitingPlayerId] = useState(null);
  const [invitedPlayerIds, setInvitedPlayerIds] = useState(() => new Set());
  // Everyone the match already has an invite out to, wherever it was sent from, so the
  // "Players you could invite" rows say Invited rather than offering to invite them again.
  const alreadyInvitedIds = useMemo(() => {
    const ids = new Set();
    normalizedInvitees.forEach((invite) => {
      const id = Number(invite?.invitee_id ?? invite?.inviteeId ?? invite?.player_id ?? invite?.playerId);
      if (Number.isFinite(id) && id > 0) ids.add(id);
    });
    return ids;
  }, [normalizedInvitees]);

  useEffect(() => {
    if (!showFillSuggestions) {
      setSuggestedPlayers([]);
      return undefined;
    }
    let alive = true;
    listRecommendedPlayers(matchId)
      .then((data) => {
        if (alive) setSuggestedPlayers(Array.isArray(data?.players) ? data.players : []);
      })
      .catch((error) => console.error("Failed to load suggested players", error));
    return () => {
      alive = false;
    };
  }, [showFillSuggestions, matchId]);

  // One tap sends the normal match invite (a text with the link), same as the invite screen.
  const handleInviteSuggested = async (player) => {
    const playerId = Number(player?.user_id ?? player?.id);
    if (!matchId || !Number.isFinite(playerId) || invitingPlayerId) return;
    setInvitingPlayerId(playerId);
    try {
      await sendInvites(matchId, { playerIds: [playerId], phoneNumbers: [] });
      setInvitedPlayerIds((prev) => new Set(prev).add(playerId));
      onToast?.(`Invite sent to ${String(player.full_name || "them").split(" ")[0]}.`);
    } catch (error) {
      onToast?.(error?.message || "Couldn't send the invite. Please try again.", "error");
    } finally {
      setInvitingPlayerId(null);
    }
  };

  // From home's players row: scroll to the player list once, when the match has drawn.
  useEffect(() => {
    if (!focusPlayers || focusedPlayersRef.current || !isOpen || !match || status !== "details") return undefined;
    const frame = requestAnimationFrame(() => {
      if (!playersSectionRef.current) return;
      focusedPlayersRef.current = true;
      playersSectionRef.current.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPlayers, isOpen, match, status]);

  // The page header's "•••": stable callbacks to the latest Edit and Cancel, given once the
  // host can still change the match, taken back when they can't.
  const editRef = useRef(null);
  const cancelRef = useRef(null);
  editRef.current = handleStartEdit;
  cancelRef.current = handleCancelMatch;
  const canChangeMatch = Boolean(isOpen && match && isHost && !isArchived && !isCancelled);
  useEffect(() => {
    if (!onHostActions) return undefined;
    onHostActions(
      canChangeMatch ? { edit: () => editRef.current?.(), cancel: () => cancelRef.current?.() } : null,
    );
    return undefined;
  }, [canChangeMatch, onHostActions]);

  if (!isOpen || !match) return null;

  const handleCalendarAction = (type) => {
    if (!eventDetails) {
      onToast?.("Match start time not available yet", "error");
      return;
    }
    try {
      if (type === "google") {
        openGoogleCalendar(eventDetails);
      } else if (type === "outlook") {
        openOutlookCalendar(eventDetails);
      } else {
        downloadICSFile(eventDetails);
      }
    } catch (error) {
      console.error(error);
      onToast?.("Unable to open calendar. Please try again.", "error");
    }
  };

  const handleSmsReminder = () => {
    if (!eventDetails) {
      onToast?.("Match start time not available yet", "error");
      return;
    }
    const messageParts = [
      "Reminder: Tennis match",
      formatDateTime ? formatDateTime(eventDetails.start) : eventDetails.start.toLocaleString(),
    ];
    if (eventDetails.location) {
      messageParts.push(`Location: ${eventDetails.location}`);
    }
    const message = messageParts.join(" \u2022 ");
    const smsUrl = `sms:?body=${encodeURIComponent(message)}`;
    window.location.href = smsUrl;
  };

  const joinDisabledReason = () => {
    if (!isOpenMatch) return "Private matches require an invite.";
    if (isArchived) return "This match has been archived.";
    if (isCancelled) return "This match has been cancelled.";
    if (!isUpcoming) return "This match is no longer accepting players.";
    if (isFull) return "This match is currently full.";
    if (
      unresolvedSinglesSlot &&
      (!selectedSlotTime || !offeredSlotOptions.locations[selectedSlotLocationIndex])
    ) {
      return "Pick a time and location to join.";
    }
    return null;
  };

  const canDeclineInvite =
    Boolean(viewerInviteToken) &&
    inviteIsPending &&
    !isHost &&
    !isJoined &&
    !isArchived &&
    !isCancelled;

  const handleDeclineInvite = async () => {
    if (!viewerInviteToken) return;
    // `currentUser` comes from buildMatchesUser, which always returns an object
    // — logged out it is { id: null, type: 2, … }. Testing the object caught
    // nobody, so the sign-in redirect below was unreachable and a signed-out
    // player's tap fell through to an API call that 403s.
    if (!currentUser?.id) {
      onRequireSignIn?.();
      return;
    }
    const confirmed = window.confirm(
      "Are you sure you want to decline this invite?",
    );
    if (!confirmed) return;
    try {
      setDecliningInvite(true);
      await rejectInvite(viewerInviteToken);
      onToast?.("Invite declined", "info");
      onUpdateMatch?.((previous) => {
        if (!previous || typeof previous !== "object") return previous;
        const existingInvite =
          viewerInvite ||
          previous.viewerInvite ||
          previous.viewer_invite ||
          null;
        if (!existingInvite || typeof existingInvite !== "object") {
          return { ...previous, viewerInvite: null };
        }
        const nextInvite = {
          ...existingInvite,
          status: "declined",
          invite_status: "declined",
          inviteStatus: "declined",
          invitation_status: "declined",
          invitationStatus: "declined",
        };
        return { ...previous, viewerInvite: nextInvite };
      });
      await onMatchRefresh?.();
      if (onReloadMatch) {
        try {
          const updated = await onReloadMatch(match.id, {
            includeArchived: false,
          });
          if (updated) {
            onUpdateMatch?.((prev) => {
              if (!prev || typeof prev !== "object") return updated;
              if (
                prev.viewerInvite &&
                !updated.viewerInvite &&
                typeof updated === "object"
              ) {
                return { ...updated, viewerInvite: prev.viewerInvite };
              }
              return updated;
            });
          }
        } catch (error) {
          if (!isMatchArchivedError(error)) {
            console.error(error);
          }
        }
      }
    } catch (error) {
      if (isMatchArchivedError(error)) {
        onToast?.(
          "This match has been archived. Invites can no longer be updated.",
          "error",
        );
      } else {
        const message =
          error?.response?.data?.message ||
          error?.message ||
          "Failed to decline invite";
        onToast?.(message, "error");
      }
    } finally {
      setDecliningInvite(false);
    }
  };

  const handleJoin = async () => {
    if (!match?.id) return;
    // `currentUser` comes from buildMatchesUser, which always returns an object
    // — logged out it is { id: null, type: 2, … }. Testing the object caught
    // nobody, so the sign-in redirect below was unreachable and a signed-out
    // player's tap fell through to an API call that 403s.
    if (!currentUser?.id) {
      onRequireSignIn?.();
      return;
    }
    const reason = joinDisabledReason();
    if (reason) {
      onToast?.(reason, "error");
      return;
    }
    try {
      setJoining(true);
      const selectedLocation = offeredSlotOptions.locations[selectedSlotLocationIndex]?.value;
      await joinMatch(match.id, unresolvedSinglesSlot
        ? {
            chosen_time: selectedSlotTime,
            chosen_location: selectedLocation,
          }
        : undefined);
      setStatus("success");
      await onMatchRefresh?.();
      if (onReloadMatch && onUpdateMatch) {
        const updated = await onReloadMatch(match.id, { includeArchived: false });
        if (updated) {
          onUpdateMatch(updated);
        }
      }
    } catch (error) {
      const errorCodeRaw =
        error?.response?.data?.error ||
        error?.data?.error ||
        error?.message ||
        "";
      const errorCode = errorCodeRaw.toString().trim().toLowerCase();
      const responseMessage = error?.response?.data?.message || "";
      const normalizedMessage = responseMessage.toString().trim().toLowerCase();

      if (isMatchArchivedError(error)) {
        onToast?.("This match has been archived. You can't join.", "error");
      } else if (
        errorCode === "match_full" ||
        errorCode === "full" ||
        normalizedMessage.includes("full")
      ) {
        setStatus("full");
        onToast?.("This match is already full.", "error");
      } else if (errorCode === "waitlist_hold") {
        onToast?.("That spot is being held for the waitlist.", "error");
        reloadMatchQuietly();
      } else if (
        errorCode === "already_joined" ||
        normalizedMessage.includes("already joined")
      ) {
        setStatus("alreadyJoined");
        onToast?.("You're already on the roster for this match.", "info");
      } else {
        const message =
          responseMessage || error?.message || "Failed to join match";
        onToast?.(message, "error");
      }
    } finally {
      setJoining(false);
    }
  };

  const handleRemoveParticipant = async (playerId, playerName) => {
    if (!match?.id || !isHost) return;
    const displayName = playerName || "this player";
    if (!window.confirm(`Remove ${displayName} from the match?`)) return;
    try {
      setRemovingParticipantId(playerId);
      await removeParticipant(match.id, playerId);
      onToast?.("Participant removed");
      await onMatchRefresh?.();
      if (onReloadMatch && onUpdateMatch) {
        const updated = await onReloadMatch(match.id, { includeArchived: false });
        if (updated) {
          onUpdateMatch(updated);
        }
      }
    } catch (error) {
      if (isMatchArchivedError(error)) {
        onToast?.(
          "This match has been archived. Participants can no longer be managed.",
          "error",
        );
      } else {
        onToast?.("Failed to remove participant", "error");
      }
    } finally {
      setRemovingParticipantId(null);
    }
  };

  const handleLeaveMatch = async () => {
    if (!match?.id) return;
    // `currentUser` comes from buildMatchesUser, which always returns an object
    // — logged out it is { id: null, type: 2, … }. Testing the object caught
    // nobody, so the sign-in redirect below was unreachable and a signed-out
    // player's tap fell through to an API call that 403s.
    if (!currentUser?.id) {
      onRequireSignIn?.();
      return;
    }
    if (!window.confirm("Need to back out? We'll let the organizer know you're leaving.")) {
      return;
    }
    try {
      setLeaving(true);
      await leaveMatch(match.id);
      onToast?.("You're off the roster. We'll notify the organizer.");
      onUpdateMatch?.((prev) =>
        pruneParticipantFromMatchData(prev, currentUser.id),
      );
      setStatus("details");
      await onMatchRefresh?.();
      if (onReloadMatch && onUpdateMatch) {
        const updated = await onReloadMatch(match.id, { includeArchived: false });
        if (updated) {
          onUpdateMatch(updated);
        }
      }
    } catch (error) {
      if (isMatchArchivedError(error)) {
        onToast?.("This match has been archived. There's nothing to leave.", "error");
      } else {
        const message =
          error?.response?.data?.message ||
          error?.message ||
          "Failed to leave match";
        onToast?.(message, "error");
      }
    } finally {
      setLeaving(false);
    }
  };

  const reloadMatchQuietly = async () => {
    try {
      await onMatchRefresh?.();
      if (onReloadMatch && onUpdateMatch) {
        const updated = await onReloadMatch(match.id, { includeArchived: false });
        if (updated) {
          onUpdateMatch(updated);
        }
      }
    } catch (error) {
      // The action itself went through; a failed refresh only leaves the view stale.
      console.warn("Failed to refresh match after a waitlist change", error);
    }
  };

  const getWaitlistErrorCode = (error) =>
    (error?.response?.data?.error || error?.data?.error || "")
      .toString()
      .trim()
      .toLowerCase();

  const handleJoinWaitlist = async () => {
    if (!match?.id || waitlistAction) return;
    if (!currentUser?.id) {
      onRequireSignIn?.();
      return;
    }
    try {
      setWaitlistAction("join");
      const response = await joinMatchWaitlist(match.id, {
        inviteToken: viewerInviteToken,
      });
      if (
        typeof response?.waitlist_count === "number" &&
        typeof response?.waitlist_position === "number"
      ) {
        setWaitlistOverride({
          waitlist_count: response.waitlist_count,
          waitlist_position: response.waitlist_position,
        });
      }
      onToast?.("You're on the waitlist.");
      await reloadMatchQuietly();
    } catch (error) {
      const code = getWaitlistErrorCode(error);
      if (code === "match_not_full") {
        onToast?.("A spot just opened up. You can join the match now.", "info");
      } else if (code === "already_waitlisted") {
        onToast?.("You're already on the waitlist.", "info");
      } else if (code === "already_joined") {
        onToast?.("You're already on the roster for this match.", "info");
      } else if (code === "invite_required") {
        onToast?.("Private matches require an invite.", "error");
      } else if (isMatchArchivedError(error)) {
        onToast?.("This match has already started.", "error");
      } else {
        onToast?.("Couldn't join the waitlist. Please try again.", "error");
      }
      await reloadMatchQuietly();
    } finally {
      setWaitlistAction(null);
    }
  };

  const handleLeaveWaitlist = async () => {
    if (!match?.id || waitlistAction) return;
    if (!window.confirm("Leave the waitlist? You'll lose your place.")) return;
    try {
      setWaitlistAction("leave");
      await leaveMatchWaitlist(match.id);
      setWaitlistOverride({
        waitlist_count: Math.max(waitlistState.count - 1, 0),
        waitlist_position: null,
      });
      onToast?.("You're off the waitlist.");
      await reloadMatchQuietly();
    } catch {
      onToast?.("Couldn't leave the waitlist. Please try again.", "error");
    } finally {
      setWaitlistAction(null);
    }
  };

  const handleClaimSpot = async () => {
    if (!match?.id || waitlistAction) return;
    try {
      setWaitlistAction("claim");
      await joinMatch(match.id);
      setStatus("success");
      await reloadMatchQuietly();
    } catch (error) {
      const code = getWaitlistErrorCode(error);
      if (code === "match_full") {
        onToast?.("Someone else got there first. You're still on the waitlist.", "error");
      } else if (code === "waitlist_not_open") {
        onToast?.("The organizer is choosing who gets this spot.", "error");
      } else if (isMatchArchivedError(error)) {
        onToast?.("This match has already started.", "error");
      } else {
        onToast?.("Couldn't claim the spot. Please try again.", "error");
      }
      await reloadMatchQuietly();
    } finally {
      setWaitlistAction(null);
    }
  };

  const handlePromoteFromWaitlist = async (entry) => {
    if (!match?.id || !isHost || waitlistAction) return;
    if (!window.confirm(`Give ${entry.name} the open spot? We'll let them know.`)) return;
    try {
      setWaitlistAction(`promote:${entry.key}`);
      await promoteWaitlistEntry(match.id, entry.playerId);
      onToast?.(`${entry.name} is in.`);
    } catch (error) {
      onToast?.(
        getWaitlistErrorCode(error) === "match_full"
          ? "There's no open spot to give right now."
          : "Couldn't promote this player. Please try again.",
        "error",
      );
    } finally {
      await reloadMatchQuietly();
      setWaitlistAction(null);
    }
  };

  const handleRemoveFromWaitlist = async (entry) => {
    if (!match?.id || !isHost || waitlistAction) return;
    if (!window.confirm(`Remove ${entry.name} from the waitlist?`)) return;
    try {
      setWaitlistAction(`remove:${entry.key}`);
      await removeWaitlistEntry(match.id, entry.playerId);
      onToast?.("Removed from the waitlist");
    } catch {
      onToast?.("Couldn't remove this player. Please try again.", "error");
    } finally {
      await reloadMatchQuietly();
      setWaitlistAction(null);
    }
  };

  const handleOpenToWaitlist = async () => {
    if (!match?.id || !isHost || waitlistAction) return;
    if (
      !window.confirm(
        "Text everyone on the waitlist? The first to claim the spot gets it.",
      )
    ) {
      return;
    }
    try {
      setWaitlistAction("open");
      await openMatchToWaitlist(match.id);
      onToast?.("Everyone on the waitlist has been texted.");
    } catch (error) {
      const code = getWaitlistErrorCode(error);
      onToast?.(
        code === "match_full"
          ? "There's no open spot right now."
          : code === "waitlist_empty"
          ? "Nobody is on the waitlist any more."
          : "Couldn't open the spot to the waitlist. Please try again.",
        "error",
      );
    } finally {
      await reloadMatchQuietly();
      setWaitlistAction(null);
    }
  };

  const renderPlayers = () => {
    const rows = playersList.map((player) => {
      const canViewProfile =
        typeof onViewPlayerProfile === "function" || Boolean(player.profileUrl);
      const canRemove =
        isHost && !player.isHost && !isArchived && !isCancelled;
      // Opens a text to them, like "Message group". Only when the API has shared their number:
      // the host sees every player's, anyone else only numbers players chose to share.
      const textNumber = normalizePhoneValue(getParticipantPhone(player.participant));
      const canDm =
        isJoined &&
        Boolean(textNumber) &&
        !idsMatch(player.playerId, currentUser?.id) &&
        !isArchived &&
        !isCancelled;
      const phoneLink =
        player.phoneDisplay && player.phoneHref ? (
          <a
            href={player.phoneHref}
            aria-label={`Call ${player.name}`}
            className="text-xs font-semibold text-emerald-600 transition hover:text-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
          >
            {player.phoneDisplay}
          </a>
        ) : null;
      const showLevelPrompt =
        !player.rating &&
        status !== "success" &&
        match?.id &&
        currentUser?.id &&
        idsMatch(player.playerId, currentUser.id);
      // The page lists players as one row each — name, then rating and number in small type,
      // actions on the right — so a full doubles roster fits on a phone screen. The modal
      // keeps its stacked cards.
      if (isPageLayout) {
        // One row each: face, name, "Host · 4.5" or their rating, and a text icon when the
        // viewer may see their number (the API only sends numbers they're allowed). Remove
        // shows only in Edit mode (the "•••" menu).
        const subtitle = [player.isHost ? "Host" : null, player.rating || null].filter(Boolean).join(" · ");
        const canText = Boolean(textNumber) && (isJoined || isHost) && !idsMatch(player.playerId, currentUser?.id) && !isArchived && !isCancelled;
        return (
          <li key={player.id} className="md-player">
            <button
              type="button"
              onClick={() => handlePlayerProfileClick(player)}
              disabled={!canViewProfile}
              tabIndex={-1}
              aria-hidden
              className={`flex-none bg-transparent p-0 ${canViewProfile ? "cursor-pointer" : "cursor-default"}`}
            >
              <Avatar name={player.name} src={player.avatar} id={player.playerId} size={36} decorative />
            </button>
            <span className="md-player__text">
              <button
                type="button"
                onClick={() => handlePlayerProfileClick(player)}
                disabled={!canViewProfile}
                className={`md-player__name bg-transparent p-0 text-left ${canViewProfile ? "cursor-pointer" : "cursor-default"}`}
                title={canViewProfile ? `View ${player.name}'s profile` : undefined}
              >
                {player.name}
              </button>
              {subtitle || player.stillOn ? (
                <span className="md-player__sub">
                  {subtitle}
                  {player.stillOn === "yes" && !isArchived && !isCancelled ? `${subtitle ? " · " : ""}Confirmed for the day` : null}
                  {player.stillOn === "waiting" && !isArchived && !isCancelled ? `${subtitle ? " · " : ""}Hasn't replied to Still on?` : null}
                </span>
              ) : null}
              {showLevelPrompt && (
                <span className="mt-1">
                  <MatchLevelPrompt matchId={match.id} variant="link" onSaved={reloadMatchQuietly} />
                </span>
              )}
            </span>
            {canRemove && isEditing ? (
              <button
                type="button"
                onClick={() => handleRemoveParticipant(player.playerId, player.name)}
                disabled={removingParticipantId === player.playerId}
                className="md-player__icon md-player__icon--remove"
                aria-label={`Remove ${player.name}`}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            ) : canText ? (
              <a className="md-player__icon" href={`sms:${textNumber}`} aria-label={`Message ${player.name}`}>
                <MessageCircle className="h-5 w-5" aria-hidden />
              </a>
            ) : null}
          </li>
        );
      }
      return (
        <div
          key={player.id}
          className="flex flex-col gap-2 rounded-2xl border border-gray-100 bg-gray-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <button
            type="button"
            onClick={() => handlePlayerProfileClick(player)}
            disabled={!canViewProfile}
            className={`flex flex-1 items-center gap-3 rounded-2xl bg-transparent p-0 text-left focus:outline-none transition-colors ${
              canViewProfile
                ? "cursor-pointer focus-visible:ring-2 focus-visible:ring-indigo-500 hover:bg-white/70"
                : "cursor-default"
            }`}
            title={
              canViewProfile ? `View ${player.name}'s profile` : undefined
            }
          >
            <PlayerAvatar
              name={player.name}
              imageUrl={player.avatar}
              fallback={getAvatarInitials(player.name)}
              variant={player.isHost ? "emerald" : "indigo"}
            />
            <div className="flex-1">
              <p className="text-sm font-black text-gray-900">
                {player.name}
                {player.isHost && (
                  <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
                    Host
                  </span>
                )}
                {player.stillOn === "yes" && !isArchived && !isCancelled && (
                  <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">
                    ✓ Confirmed
                  </span>
                )}
                {player.stillOn === "waiting" && !isArchived && !isCancelled && (
                  <span
                    className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700"
                    title="We texted them to check they're still on, and they haven't replied yet"
                  >
                    Hasn't replied
                  </span>
                )}
              </p>
              {player.rating && (
                <p className="text-xs font-semibold text-gray-500">
                  Rating {player.rating}
                </p>
              )}
            </div>
          </button>
          {showLevelPrompt && (
              <div className="pl-[52px] sm:pl-0">
                <MatchLevelPrompt matchId={match.id} variant="link" onSaved={reloadMatchQuietly} />
              </div>
            )}
          {(phoneLink || canDm || canRemove) && (
            <div className="flex items-center gap-2 sm:ml-4">
              {phoneLink}
              {canDm && (
                <button
                  type="button"
                  onClick={() => openSmsComposer([textNumber], onToast)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-violet-500 transition-colors hover:bg-violet-50"
                  aria-label={`Text ${player.name}`}
                >
                  <MessageCircle className="h-4 w-4" />
                </button>
              )}
              {canRemove && (
                <button
                  type="button"
                  onClick={() => handleRemoveParticipant(player.playerId, player.name)}
                  disabled={removingParticipantId === player.playerId}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-gray-400 transition-colors hover:text-red-500 disabled:opacity-60"
                  aria-label={`Remove ${player.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>
      );
    });
    return (
      <div className={isPageLayout ? "space-y-2" : "space-y-3"}>
        {isPageLayout ? (
          <ul className="md-players">
            {rows}
            {Array.from({ length: openSpotCount }).map((_, index) => (
              <li key={`open-spot-${index}`} className="md-player">
                <span className="md-player__open" aria-hidden />
                <span className="md-player__open-label">Open spot</span>
              </li>
            ))}
          </ul>
        ) : (
          rows
        )}
        {openSpotCount > 0 && !isPageLayout && (
          <section className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-4 shadow-inner">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <Users className="h-4 w-4 text-slate-500" />
              <span>
                {openSpotCount === 1 ? "1 open spot" : `${openSpotCount} open spots`}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {openSpotCount === 1
                ? "Waiting on one more player to join."
                : "Waiting on more players to join."}
            </p>
            <div
              className="mt-3 grid grid-cols-1 gap-1 sm:grid-cols-2"
              role="list"
              aria-label="Open spots"
            >
              {Array.from({ length: openSpotCount }).map((_, index) => (
                <div
                  key={`open-slot-${index}`}
                  role="listitem"
                  className="h-1.5 rounded-full bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200"
                >
                  <span className="sr-only">
                    {`Open spot ${index + 1} of ${openSpotCount}`}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  };

  const renderOfferedSlotSummary = () => {
    if (!unresolvedSinglesSlot) return null;
    const hasTimes = offeredSlotOptions.times.length > 0;
    const hasLocations = offeredSlotOptions.locations.length > 0;
    if (!hasTimes && !hasLocations) return null;

    return (
      <section className="grid gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 sm:grid-cols-2">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-black text-emerald-900">
            <Calendar className="h-4 w-4 text-emerald-700" />
            Time options
          </div>
          <div className="space-y-1.5">
            {hasTimes ? (
              offeredSlotOptions.times.map((option, index) => (
                <div
                  key={`${option.value}-${index}`}
                  className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-gray-700"
                >
                  {option.label}
                </div>
              ))
            ) : (
              <p className="text-sm font-semibold text-emerald-700">No time options yet</p>
            )}
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-black text-emerald-900">
            <MapPin className="h-4 w-4 text-emerald-700" />
            Location options
          </div>
          <div className="space-y-1.5">
            {hasLocations ? (
              offeredSlotOptions.locations.map((option, index) => (
                <div
                  key={`${option.value.location_text}-${index}`}
                  className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-gray-700"
                >
                  {option.label}
                </div>
              ))
            ) : (
              <p className="text-sm font-semibold text-emerald-700">No location options yet</p>
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderPendingInvites = () => (
    <section className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
      <div className="flex items-center gap-2">
        <Mail className="h-4 w-4 text-blue-600" />
        <p className="text-sm font-black text-blue-900">
          Waiting on responses ({pendingInvitesList.length})
        </p>
      </div>
      <div className="space-y-2">
        {pendingInvitesList.map((invite) => (
          <div
            key={invite.key}
            className="flex items-center gap-3 rounded-xl border border-blue-100 bg-white px-3 py-2"
          >
            <PlayerAvatar
              name={invite.name}
              imageUrl={invite.avatar}
              fallback={getAvatarInitials(invite.name)}
              variant="indigo"
            />
            <div className="flex-1">
              <p className="text-sm font-black text-gray-900">{invite.name}</p>
              {invite.contactDisplay && (
                <p className="text-xs font-semibold text-gray-500">
                  {invite.contactDisplay.type === "phone"
                    ? `Cell ${invite.contactDisplay.label}`
                    : invite.contactDisplay.label}
                </p>
              )}
            </div>
            {invite.contactHref && (
              <a
                href={invite.contactHref}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600 transition hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
                aria-label={
                  invite.contactDisplay?.type === "phone"
                    ? `Call ${invite.name}`
                    : `Email ${invite.name}`
                }
              >
                {invite.contactDisplay?.type === "phone" ? (
                  <Phone className="h-4 w-4" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
              </a>
            )}
          </div>
        ))}
      </div>
    </section>
  );

  const renderWaitlist = () => (
    <section
      id={MATCH_WAITLIST_ID}
      className={`scroll-mt-24 space-y-3 rounded-2xl border border-violet-100 bg-violet-50 ${isPageLayout ? "p-3" : "p-4"}`}
    >
      <div className="flex items-center gap-2">
        <ClipboardList className="h-4 w-4 text-violet-600" />
        <p className="text-sm font-black text-violet-900">
          Waitlist ({waitlistEntries.length})
        </p>
      </div>
      <p className="text-xs font-semibold text-violet-700">
        {waitlistState.isOpenToWaitlist
          ? "Open to the waitlist. The first to claim the spot gets it, or you can still promote someone yourself."
          : waitlistState.hostCanPromote
          ? "A spot is open. Promote someone, or open it to everyone waiting."
          : "Only you can see who is waiting. Promote someone when a spot opens."}
      </p>
      {/* On the page the entries share one list, like the players above, so a name isn't
          squeezed by a card's padding on a phone. */}
      <div
        className={
          isPageLayout
            ? "divide-y divide-violet-50 overflow-hidden rounded-xl border border-violet-100 bg-white"
            : "space-y-2"
        }
      >
        {waitlistEntries.map((entry) => (
          <div
            key={entry.key}
            className={`flex items-center py-2 ${
              isPageLayout ? "gap-2.5 px-2.5" : "gap-3 rounded-xl border border-violet-100 bg-white px-3"
            }`}
          >
            <PlayerAvatar
              name={entry.name}
              imageUrl={entry.avatar}
              fallback={getAvatarInitials(entry.name)}
              variant="indigo"
              size={isPageLayout ? "sm" : undefined}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black text-gray-900">{entry.name}</p>
              {(entry.rating || entry.joinedLabel) && (
                <p className="text-xs font-semibold text-gray-500">
                  {/* Each part stays whole, so a narrow row breaks between them, not inside one. */}
                  {[entry.rating ? `Rating ${entry.rating}` : "", entry.joinedLabel]
                    .filter(Boolean)
                    .map((part, index) => (
                      <React.Fragment key={part}>
                        {index > 0 && " \u2022 "}
                        <span className="whitespace-nowrap">{part}</span>
                      </React.Fragment>
                    ))}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => handlePromoteFromWaitlist(entry)}
              disabled={!waitlistState.hostCanPromote || Boolean(waitlistAction)}
              className={`flex-none rounded-xl bg-violet-500 py-1.5 text-xs font-black text-white shadow-sm transition-all hover:bg-violet-600 disabled:cursor-not-allowed disabled:opacity-50 ${
                isPageLayout ? "px-2.5" : "px-3"
              }`}
            >
              {waitlistAction === `promote:${entry.key}` ? "Promoting..." : "Promote"}
            </button>
            <button
              type="button"
              onClick={() => handleRemoveFromWaitlist(entry)}
              disabled={Boolean(waitlistAction)}
              className={`flex flex-none items-center justify-center rounded-full bg-violet-50 text-gray-400 transition-colors hover:text-red-500 disabled:opacity-60 ${
                isPageLayout ? "h-8 w-8" : "h-9 w-9"
              }`}
              aria-label={`Remove ${entry.name} from the waitlist`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      {waitlistState.hostCanOpen && (
        <button
          type="button"
          onClick={handleOpenToWaitlist}
          disabled={Boolean(waitlistAction)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-200 bg-white px-4 py-2 text-sm font-black text-violet-700 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          {waitlistAction === "open" ? "Opening..." : "Open to waitlist"}
        </button>
      )}
    </section>
  );

  const renderDeclinedInvites = () => (
    <section className="space-y-3 rounded-2xl border border-red-100 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span aria-hidden="true">❌</span>
          <p className="text-sm font-black text-gray-900">Declined</p>
        </div>
        <span
          className="rounded-full px-2.5 py-1 text-xs font-black"
          style={{
            backgroundColor: "#FEF2F2",
            border: "1px solid #FECACA",
            color: "#DC2626",
          }}
        >
          {declinedInvitesList.length}
        </span>
      </div>
      <div className="space-y-2">
        {declinedInvitesList.map((invite) => (
          <div
            key={invite.key}
            className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2"
          >
            <div
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black text-white shadow-sm"
              style={{ backgroundColor: "#94A3B8" }}
              aria-label={`${invite.name} avatar`}
              role="img"
            >
              {getAvatarInitials(invite.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black" style={{ color: "#64748B" }}>
                {invite.name}
              </p>
              <p
                className="font-semibold"
                style={{ color: "#94A3B8", fontSize: "11px", lineHeight: 1.35 }}
              >
                Declined{invite.declinedDate ? ` · ${invite.declinedDate}` : ""}
              </p>
            </div>
            {invite.phoneHref && (
              <a
                href={invite.phoneHref}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-500 transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
                aria-label={`Call ${invite.name}`}
                title={invite.phone || `Call ${invite.name}`}
              >
                <Phone className="h-4 w-4" />
              </a>
            )}
          </div>
        ))}
      </div>
    </section>
  );

  const headerChips = (
    <div className="flex flex-wrap items-center gap-2">
      {startDate && (
        <span className="inline-flex items-center gap-2 rounded-full bg-purple-50 px-3 py-1.5 text-xs font-black text-purple-700">
          <Calendar className="h-3.5 w-3.5" />
          {headerDateTimeLabel}
        </span>
      )}
      {matchDistanceLabel && (
        <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-black text-blue-600">
          <MapPin className="h-3.5 w-3.5" />
          {matchDistanceLabel}
        </span>
      )}
      {matchPrivacy === "private" ? (
        <span className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1.5 text-xs font-black text-gray-600">
          Private Match
        </span>
      ) : (
        <>
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-black text-emerald-600">
            Open Match
          </span>
          {isHiddenMatch && (
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-black text-amber-700">
              <EyeOff className="h-3.5 w-3.5" />
              Link-only match
            </span>
          )}
        </>
      )}
      {isOpenMatch && suggestedSkillLevel && (
        <span className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-black text-amber-700">
          NTRP {suggestedSkillLevel}
        </span>
      )}
      {isOpenMatch && genderDisplay && genderDisplay !== "Any" && (
        <span className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-black text-slate-600">
          {genderDisplay}
        </span>
      )}
      {isOpenMatch && verifiedOnly && (
        <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-black text-blue-700">
          Verified-only
        </span>
      )}
      {Number.isFinite(capacityLimit) && (
        <span className="inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-black text-orange-600">
          {committedCount}/{capacityLimit} players
        </span>
      )}
    </div>
  );

  // formOnly: the page layout puts "Edit match" in its side panel and shows only the form here.
  const renderEditControls = ({ formOnly = false } = {}) => {
    if (!isHost || isArchived || isCancelled) return null;
    if (formOnly && !isEditing) return null;
    return (
      <section className="space-y-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        {formOnly && <p className="text-sm font-black text-gray-900">Edit match</p>}
        <div className={`flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between${formOnly ? " hidden" : ""}`}>
          <div>
            <p className="text-sm font-black text-gray-900">Manage match details</p>
            <p className="text-xs font-semibold text-gray-500">
              Update the schedule and match information for your players.
            </p>
          </div>
          {!isEditing && (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-gray-200 px-3 py-2 text-xs font-black text-gray-700 transition hover:bg-gray-50"
            >
              <Pencil className="h-4 w-4" />
              Edit match
            </button>
          )}
        </div>
        {isEditing && (
          <form className="space-y-4" onSubmit={handleEditSubmit}>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Date
                <input
                  type="date"
                  value={editForm.date}
                  onChange={(event) => handleEditFieldChange("date", event.target.value)}
                  className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  required
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Time
                <input
                  type="time"
                  value={editForm.time}
                  onChange={(event) => handleEditFieldChange("time", event.target.value)}
                  className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  required
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
              <div className="flex items-center justify-between gap-2">
                <span>Location</span>
                {recentLocations.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setShowSavedLocations((prev) => !prev)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Saved
                  </button>
                )}
              </div>
              <div className="rounded-xl">
                {googleApiKey ? (
                  <Autocomplete
                    apiKey={googleApiKey}
                    value={editForm.location}
                    onChange={(event) => handleEditLocationChange(event.target.value)}
                    onPlaceSelected={handleEditLocationSelect}
                    options={{
                      types: ["establishment"],
                      fields: ["formatted_address", "geometry", "name"],
                    }}
                    placeholder="Where are you playing?"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  />
                ) : (
                  <input
                    type="text"
                    value={editForm.location}
                    onChange={(event) => handleEditLocationChange(event.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                    placeholder="Where are you playing?"
                    required
                  />
                )}
              </div>
              {showSavedLocations && recentLocations.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {recentLocations.map((location) => {
                    const isActive =
                      editForm.location?.trim().toLowerCase() ===
                      location.label.toLowerCase();
                    return (
                      <button
                        key={location.label}
                        type="button"
                        onClick={() => handleApplySavedLocation(location)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                          isActive
                            ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                            : "border-gray-200 bg-white text-gray-600 hover:border-emerald-300 hover:text-emerald-700"
                        }`}
                        title={`Use ${location.label}`}
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        {location.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Match format
              <select
                value={editForm.matchFormat}
                onChange={(event) => handleEditFieldChange("matchFormat", event.target.value)}
                className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              >
                <option value="">Select format</option>
                {availableMatchFormats.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            {isOpenMatch && (
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Level
                <select
                  value={editForm.level}
                  onChange={(event) => handleEditFieldChange("level", event.target.value)}
                  className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                >
                  <option value="">Select level</option>
                  {availableSkillLevels.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.desc ? `${option.label} – ${option.desc}` : option.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {isOpenMatch && (
              <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Player limit
                <input
                  type="number"
                  inputMode="numeric"
                  min={PLAYER_LIMIT_MIN}
                  max={PLAYER_LIMIT_MAX}
                  step={1}
                  value={editForm.playerLimit}
                  onChange={(event) =>
                    handleEditPlayerLimitChange(event.target.value)
                  }
                  className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                  placeholder={`${PLAYER_LIMIT_MIN}-${PLAYER_LIMIT_MAX}`}
                  required
                />
                <span className="text-[11px] font-medium text-gray-400">
                  Total players including you. Between {PLAYER_LIMIT_MIN} and {PLAYER_LIMIT_MAX}.
                </span>
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Notes for players (courts, parking)
              <textarea
                rows={3}
                value={editForm.notes}
                onChange={(event) => handleEditFieldChange("notes", event.target.value)}
                className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                placeholder="Which courts, where to park"
              />
            </label>
            <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5">
              <input
                type="checkbox"
                checked={notifyPlayersOnEdit}
                onChange={(event) => setNotifyPlayersOnEdit(event.target.checked)}
                className="mt-0.5 h-4 w-4 flex-shrink-0 rounded border-gray-300 text-emerald-500 focus:ring-emerald-500"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-bold text-gray-800">
                  Text and email players about this change
                </span>
                <span className="text-xs font-medium text-gray-500">
                  {notifyPlayersOnEdit
                    ? "Everyone in the match, invited or on the waitlist gets the new details."
                    : "No one is notified. They'll see the new details when they open the match."}
                </span>
              </span>
            </label>
            {editError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{editError}</span>
              </div>
            )}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={handleCancelMatch}
                disabled={editSaving || cancellingMatch}
                className="inline-flex items-center gap-2 self-start rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-black text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Ban className="h-4 w-4" />
                {cancellingMatch ? "Cancelling..." : "Cancel match"}
              </button>
              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end sm:gap-2">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={editSaving || cancellingMatch}
                  className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving || cancellingMatch || !hasEditChanges}
                  className="inline-flex items-center justify-center rounded-xl bg-emerald-500 px-4 py-2 text-sm font-black text-white shadow-sm transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {editSaving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>
    );
  };

  // The host's tools for filling the match: heads-up texts, invite lists, the slot
  // picker and adding a connection. Shared by the modal and the page layout.
  const renderFillSections = () => (
    <>
          {isHost && isOpenMatch && !isArchived && !isCancelled && (
            <section className="space-y-3 rounded-2xl border border-violet-100 bg-violet-50 p-4">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-violet-600" />
                <p className="text-sm font-black text-violet-900">Notify players</p>
              </div>
              <p className="text-xs font-semibold text-violet-700">
                Send a heads-up SMS. This does not reserve a spot.
              </p>
              <div className="relative">
                <input
                  value={notifySearch}
                  onChange={(event) => setNotifySearch(event.target.value)}
                  placeholder="Search players to notify"
                  className="w-full rounded-xl border border-violet-100 bg-white px-3 py-2 text-sm font-semibold text-gray-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-100"
                />
                {notifyResults.length > 0 && (
                  <div className="absolute z-10 mt-2 max-h-56 w-full overflow-y-auto rounded-xl border border-violet-100 bg-white shadow-xl">
                    {notifyResults.map((player) => {
                      const id = Number(player.user_id ?? player.id);
                      const name = getPlayerSearchName(player);
                      return (
                        <button
                          key={id || name}
                          type="button"
                          onClick={() => handleAddNotifyPlayer(player)}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm font-semibold text-gray-700 hover:bg-violet-50"
                        >
                          <span>{name}</span>
                          <Plus className="h-4 w-4 text-violet-500" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {notifySelected.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {notifySelected.map((player) => {
                    const id = Number(player.user_id ?? player.id);
                    const name = getPlayerSearchName(player);
                    return (
                      <span
                        key={id || name}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-700"
                      >
                        {name}
                        <button
                          type="button"
                          onClick={() =>
                            setNotifySelected((prev) =>
                              prev.filter((item) => normalizePlayerId(item) !== id),
                            )
                          }
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={handleSendNotifications}
                disabled={notifySelected.length === 0 || notifySending}
                className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-black text-white shadow-sm transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {notifySending ? "Sending" : `Send to ${notifySelected.length || 0}`}
              </button>

              <div className="space-y-2">
                <p className="text-xs font-black uppercase tracking-wide text-violet-700">
                  Notified {matchNotifications.length}
                </p>
                {notificationsLoading ? (
                  <p className="text-xs font-semibold text-violet-700">Loading notified players...</p>
                ) : matchNotifications.length === 0 ? (
                  <p className="text-xs font-semibold text-violet-700">No heads-up notifications sent yet.</p>
                ) : (
                  matchNotifications.map((notification) => {
                    const profile = notification.profile || {};
                    const name = profile.full_name || `Player ${notification.player_id}`;
                    return (
                      <div
                        key={notification.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2"
                      >
                        <div>
                          <p className="text-sm font-black text-gray-900">{name}</p>
                          <p className="text-xs font-semibold text-gray-500">
                            {notification.status || "delivered"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteNotification(notification.id)}
                          className="rounded-full p-2 text-gray-400 hover:bg-red-50 hover:text-red-500"
                          aria-label={`Remove notification for ${name}`}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {isHost && matchPrivacy === "private" && pendingInvitesList.length > 0 && (
            renderPendingInvites()
          )}

          {isHost && matchPrivacy === "private" && declinedInvitesList.length > 0 && (
            renderDeclinedInvites()
          )}

          {unresolvedSinglesSlot && !isJoined && !isArchived && !isCancelled && (
            <section className="space-y-4 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
              <div>
                <p className="text-sm font-black text-emerald-900">Pick your slot</p>
                <p className="mt-1 text-xs font-semibold text-emerald-700">
                  Your choice locks the match time and court when you join.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-black uppercase tracking-wide text-emerald-800">
                  Time
                  <select
                    value={selectedSlotTime}
                    onChange={(event) => setSelectedSlotTime(event.target.value)}
                    className="mt-2 w-full rounded-xl border border-emerald-100 bg-white px-3 py-2 text-sm font-semibold normal-case tracking-normal text-gray-800"
                  >
                    {offeredSlotOptions.times.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-black uppercase tracking-wide text-emerald-800">
                  Location
                  <select
                    value={selectedSlotLocationIndex}
                    onChange={(event) => setSelectedSlotLocationIndex(Number(event.target.value))}
                    className="mt-2 w-full rounded-xl border border-emerald-100 bg-white px-3 py-2 text-sm font-semibold normal-case tracking-normal text-gray-800"
                  >
                    {offeredSlotOptions.locations.map((option, index) => (
                      <option key={`${option.value.location_text}-${index}`} value={index}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>
          )}

          {isHost && match?.id && !isArchived && !isCancelled && (
            <AddConnectionsSection
              matchId={match.id}
              onAdded={reloadMatchQuietly}
              onToast={onToast}
              onInviteOthers={canManageInvites ? handleManageInvites : undefined}
            />
          )}
    </>
  );

  const renderShareSection = () => {
    const shareContainerTone = isHiddenMatch
      ? "border-amber-200 bg-amber-50"
      : "border-emerald-100 bg-emerald-50";
    const shareHeadingTone = isHiddenMatch ? "text-amber-900" : "text-emerald-900";
    const shareBodyTone = isHiddenMatch ? "text-amber-700" : "text-emerald-700";
    const shareLinkBorderTone = isHiddenMatch ? "border-amber-200" : "border-emerald-100";
    const shareCopyButtonTone = isHiddenMatch
      ? "bg-amber-500 hover:bg-amber-600"
      : "bg-emerald-500 hover:bg-emerald-600";
    const shareActionButtonTone = isHiddenMatch
      ? "text-amber-700 hover:bg-amber-100"
      : "text-emerald-700 hover:bg-emerald-50";
    const ShareIcon = isHiddenMatch ? EyeOff : Share2;
    const shareHeaderLabel = isHiddenMatch ? "Link-only match" : "Invite other players";
    const shareBodyCopy = isHiddenMatch
      ? "This match stays off the public feed. Share the invite link directly with players you trust."
      : "Share this match link with tennis friends so they can grab a spot before it fills up.";
    return (
      <>
          {!isArchived && !isCancelled && (
            isOpenMatch ? (
              <section className={`space-y-3 rounded-2xl border ${shareContainerTone} p-4`}>
                <div className={`flex items-center gap-2 text-sm font-black ${shareHeadingTone}`}>
                  <ShareIcon className="h-4 w-4" />
                  {shareHeaderLabel}
                </div>
                <p className={`text-xs font-semibold ${shareBodyTone}`}>
                  {shareBodyCopy}
                </p>
                <div className="flex flex-col gap-2">
                  <div className={`flex items-center gap-2 rounded-xl border ${shareLinkBorderTone} bg-white px-3 py-2 text-xs font-semibold text-gray-600`}>
                    <span className="flex-1 truncate font-mono text-gray-700">
                      {shareLoading
                        ? "Generating share link..."
                        : shareLinkReady
                        ? shareLink
                        : "Share link unavailable"}
                    </span>
                    <button
                      type="button"
                      onClick={shareLinkReady ? handleCopyShareLink : handleRefreshShareLink}
                      disabled={shareLoading || (!shareLinkReady && !shareError)}
                      className={`flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-black text-white shadow-sm transition-all hover:shadow disabled:cursor-not-allowed disabled:opacity-60 ${shareCopyButtonTone}`}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {shareCopied ? "Copied!" : shareLinkReady ? "Copy" : "Retry"}
                    </button>
                  </div>
                  {!shareLoading && shareError && (
                    <div className="flex items-start justify-between gap-2 text-xs font-semibold text-rose-600">
                      <span className="flex-1">{shareError}</span>
                      <button
                        type="button"
                        onClick={handleRefreshShareLink}
                        className="text-rose-600 underline-offset-2 hover:underline"
                      >
                        Try again
                      </button>
                    </div>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={handleShareSms}
                    disabled={!shareLinkReady}
                    className={`flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-60 ${shareActionButtonTone}`}
                  >
                    <MessageCircle className="h-4 w-4" />
                    Text link
                  </button>
                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    disabled={!shareLinkReady}
                    className={`flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-60 ${shareActionButtonTone}`}
                  >
                    <Send className="h-4 w-4" />
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={handleShareEmail}
                    disabled={!shareLinkReady}
                    className={`flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-60 ${shareActionButtonTone}`}
                  >
                    <Mail className="h-4 w-4" />
                    Email invite
                  </button>
                </div>
              </section>
            ) : (
              isHost && (
                <section className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-black text-blue-900">
                    <UserPlus className="h-4 w-4" />
                    Invite players directly
                  </div>
                  <p className="text-xs font-semibold text-blue-700">
                    Send invites to specific players just like when you created the match.
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={handleManageInvites}
                      disabled={!canManageInvites}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-black text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <UserPlus className="h-4 w-4" />
                      Manage invites
                    </button>
                    {!canManageInvites && (
                      <p className="mt-2 text-xs font-semibold text-blue-600">
                        Invites are unavailable right now.
                      </p>
                    )}
                  </div>
                </section>
              )
            )
          )}
      </>
    );
  };

  const renderNotes = () => (
    <>
          {match.notes && (
            <section className="rounded-2xl border border-gray-100 bg-white p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100">
                  <FileText className="h-5 w-5 text-indigo-600" />
                </div>
                <div>
                  <p className="text-sm font-black text-gray-900">Notes from Organizer</p>
                  <p className="mt-1 text-sm font-semibold text-gray-600">{match.notes}</p>
                </div>
              </div>
            </section>
          )}
    </>
  );

  const renderStatusNotices = () => {
    const showWaitlistPanel = waitlistState.canJoin || waitlistState.isWaitlisted;
    return (
      <>
          {matchPrivacy === "private" && (
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm font-semibold text-gray-600">
              Private matches can be joined with an invite. Reach out to the organizer if you need access.
            </div>
          )}

          {isArchived && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-600">
              This match has been archived. Actions are disabled.
            </div>
          )}

          {isCancelled && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-600">
              This match has been cancelled by the organizer.
            </div>
          )}

          {status === "full" && !isJoined && !showWaitlistPanel && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-700">
              <AlertCircle className="mt-0.5 h-4 w-4" />
              This match is currently full.
            </div>
          )}

          {status === "alreadyJoined" && !isHost && (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
              <Check className="mt-0.5 h-4 w-4" />
              {canLeaveMatch
                ? "You're already on the roster. Need to back out? You can leave the match below."
                : "You're already on the roster. Reach out to the organizer if you need changes."}
            </div>
          )}
      </>
    );
  };

  // Join, waitlist, leave and decline: the player's actions for this match.
  const renderPrimaryActions = () => {
    // The page uses the app's purple buttons; the modal keeps its own look.
    const joinButtonClass = isPageLayout
      ? "flex w-full min-h-[48px] items-center justify-center gap-2 rounded-xl bg-violet-500 px-6 text-[15px] font-semibold text-white transition hover:bg-violet-600 disabled:cursor-not-allowed disabled:opacity-50"
      : "flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 px-6 py-3 text-sm font-black text-white shadow-lg transition-all hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50";
    const waitlistButtonClass =
      "flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-violet-600 px-6 py-3 text-sm font-black text-white shadow-lg transition-all hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50";
    const leaveButtonClass = isPageLayout
      ? "flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
      : "flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-6 py-3 text-sm font-black text-white shadow-lg transition-all hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50";
    const disabledReason = joinDisabledReason();
    const showWaitlistPanel = waitlistState.canJoin || waitlistState.isWaitlisted;
    return (
      <>
          {canLeaveMatch ? (
            <button
              type="button"
              onClick={handleLeaveMatch}
              disabled={leaving || isArchived || isCancelled}
              className={leaveButtonClass}
            >
              {leaving ? "Leaving match..." : "Leave this match"}
            </button>
          ) : (
            <>
              {showWaitlistPanel && (
                <div className="mb-2 space-y-3">
                  {waitlistState.isWaitlisted ? (
                    <div className="rounded-2xl border border-violet-100 bg-violet-50 p-4 text-center">
                      <p className="text-sm font-black text-violet-900">
                        {formatWaitlistStanding(waitlistState.position, waitlistState.count)}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-violet-700">
                        {waitlistState.canClaim
                          ? "A spot is open. The first to claim it gets it."
                          : waitlistState.awaitingOrganiser
                          ? "A spot has opened. The organizer is choosing who gets it."
                          : "If a spot opens, the organizer chooses who gets it."}
                      </p>
                    </div>
                  ) : (
                    <p className="text-center text-xs font-semibold text-gray-500">
                      {waitlistState.seatHeld
                        ? "A spot has opened and is being held for the waitlist. The organizer chooses who gets it."
                        : "This match is full. If a spot opens, the organizer chooses who gets it."}
                    </p>
                  )}
                  {waitlistState.canClaim && (
                    <button
                      type="button"
                      onClick={handleClaimSpot}
                      disabled={Boolean(waitlistAction)}
                      className={joinButtonClass}
                    >
                      {waitlistAction === "claim" ? "Claiming spot..." : "Claim this spot"}
                    </button>
                  )}
                  {waitlistState.canJoin && (
                    <button
                      type="button"
                      onClick={handleJoinWaitlist}
                      disabled={Boolean(waitlistAction)}
                      className={isPageLayout ? joinButtonClass : waitlistButtonClass}
                    >
                      {waitlistAction === "join" ? "Joining waitlist..." : "Join waitlist"}
                    </button>
                  )}
                  {waitlistState.canLeave && (
                    <button
                      type="button"
                      onClick={handleLeaveWaitlist}
                      disabled={Boolean(waitlistAction)}
                      className="flex w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white px-6 py-3 text-sm font-black text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {waitlistAction === "leave" ? "Leaving waitlist..." : "Leave waitlist"}
                    </button>
                  )}
                </div>
              )}
              {isOpenMatch && !showWaitlistPanel && (
                <button
                  type="button"
                  onClick={handleJoin}
                  disabled={joining || !!disabledReason || status !== "details"}
                  className={joinButtonClass}
                >
                  {joining ? "Joining match..." : "Join this match"}
                </button>
              )}
              {status === "details" && disabledReason && (
                <p className="mt-2 text-center text-xs font-semibold text-gray-500">{disabledReason}</p>
              )}
              {isOpenMatch &&
                !showWaitlistPanel &&
                status === "details" &&
                (!disabledReason || unresolvedSinglesSlot) &&
                !isJoined &&
                !canDeclineInvite &&
                Boolean(currentUser?.id) &&
                match?.id && (
                  <SuggestTimeSection
                    match={match}
                    initiallyOpen={openSuggestTime}
                    hostFirstName={hostName === "Match Organizer" ? "" : hostName.split(" ")[0]}
                    onToast={onToast}
                  />
                )}
              {(remainingSpots !== null || unresolvedSinglesSlot) && (
                <p className="mt-2 text-center text-xs font-semibold text-gray-500">
                  {unresolvedSinglesSlot
                    ? "1 singles slot available"
                    : `${remainingSpots} spot${remainingSpots === 1 ? "" : "s"} remaining`}
                </p>
              )}
              {canDeclineInvite && (
                <button
                  type="button"
                  onClick={handleDeclineInvite}
                  disabled={decliningInvite}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white px-6 py-3 text-sm font-black text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {decliningInvite ? "Declining invite..." : "Decline invite"}
                </button>
              )}
              {canDeclineInvite && Boolean(currentUser?.id) && match?.id && (
                <SuggestTimeSection
                  match={match}
                  initiallyOpen={openSuggestTime}
                  hostFirstName={hostName === "Match Organizer" ? "" : hostName.split(" ")[0]}
                  onToast={onToast}
                />
              )}
            </>
          )}
      </>
    );
  };

  const renderDefaultView = () => {
    return (
      <div className="flex flex-col">
        <div className="flex flex-col gap-4 border-b border-gray-100 pb-5">
          <div className="flex items-center gap-3">
            <PlayerAvatar
              name={hostName}
              imageUrl={hostAvatar}
              fallback={getAvatarInitials(hostName)}
              size="lg"
              variant="emerald"
            />
            <div>
              <h2 id="match-details-heading" className="text-xl font-black text-gray-900">
                Match Details
              </h2>
              <p className="text-sm font-semibold text-gray-500">Hosted by {hostName}</p>
            </div>
          </div>
          {headerChips}
        </div>

        <div className="space-y-6 py-5">
          {renderEditControls()}
          {isOpenMatch && isHiddenMatch && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <EyeOff className="h-5 w-5 flex-shrink-0 text-amber-600" />
              <p className="text-sm font-semibold text-amber-700">
                This match stays off the public feed. Share the invite link directly with players you trust.
              </p>
            </div>
          )}
          {renderOfferedSlotSummary()}
          {isHost && match?.id && !isArchived && !isCancelled && (
            <TimeSuggestionsSection match={match} onAccepted={reloadMatchQuietly} onToast={onToast} />
          )}
          <section className="rounded-2xl bg-gray-50 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100">
                <MapPin className="h-5 w-5 text-red-600" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-black text-gray-900">Location</p>
                {match.location_text || match.location ? (
                  <p className="text-sm font-semibold text-gray-700">
                    {match.map_url || match.mapUrl ? (
                      <a
                        href={match.map_url || match.mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-600 underline-offset-2 hover:underline"
                      >
                        {match.location_text || match.location}
                      </a>
                    ) : (
                      match.location_text || match.location
                    )}
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-gray-500">Location coming soon</p>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-gray-50 p-4">
            <div className="mb-3 flex items-center gap-2">
              <Trophy className="h-4 w-4 text-violet-600" />
              <p className="text-sm font-black text-gray-900">Match info</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs font-black uppercase tracking-wide text-gray-400">Format</p>
                <p className="font-semibold text-gray-800">
                  {match.match_format || match.format || "TBA"}
                </p>
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-wide text-gray-400">Level</p>
                <p className="font-semibold text-gray-800">
                  {suggestedSkillLevel || "All levels"}
                </p>
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-wide text-gray-400">Category</p>
                <p className="font-semibold text-gray-800">
                  {genderDisplay || "Any"}
                </p>
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-wide text-gray-400">Balls</p>
                <p className="font-semibold text-gray-800">
                  {ballsDisplay || "Not specified"}
                </p>
              </div>
            </div>
            {verifiedOnly && (
              <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                Verified rating required
              </div>
            )}
          </section>

          <section ref={playersSectionRef} className="scroll-mt-20 space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-500" />
              <p className="text-sm font-black text-gray-900">
                Players
                {Number.isFinite(capacityLimit) && ` (${capacityLimit} max)`}
              </p>
              {waitlistState.count > 0 && (
                <span className="ml-auto rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-700">
                  {formatWaitlistCount(waitlistState.count)}
                </span>
              )}
            </div>
            {renderPlayers()}
            {waitlistEntries.length > 0 && renderWaitlist()}
            {isHost && (
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-black text-emerald-900">
                      Message participants
                    </p>
                    <p className="text-xs font-semibold text-emerald-700">
                      {messageParticipantsDescription}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openSmsComposer(participantPhoneRecipients, onToast)
                    }
                    disabled={!canMessageParticipants}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-black text-white shadow-sm transition-all hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Message group
                  </button>
                </div>
              </div>
            )}
          </section>

          {renderFillSections()}

          {renderShareSection()}

          {renderNotes()}

          {renderStatusNotices()}
        </div>

        <div className="border-t border-gray-100 pt-5">
          {renderPrimaryActions()}
        </div>
      </div>
    );
  };

  // "Fill your match" (the page, host, while spots are open): Invite players (search by name or
  // phone, Suggested with short reasons, and "Add without asking" for players they've played
  // with) or Text a group (the heads-up texts). Under both, who's been contacted, with friendly
  // statuses.
  const renderFillYourMatch = (suggested) => {
    const joinedIds = committedParticipants.map((participant) => getParticipantPlayerId(participant)).filter(Boolean);
    const contacts = contactStatuses(
      matchNotifications.map((notification) => ({
        playerId: notification.player_id ?? null,
        name: notification.profile?.full_name || "",
        photo: notification.profile?.profile_picture || null,
      })),
      normalizedInvitees
        .map((invite) => ({
          playerId: invite?.invitee_id ?? invite?.inviteeId ?? invite?.player_id ?? null,
          name: getInviteDisplayName(invite, null) || "",
          photo: getInviteAvatar(invite),
          inviteStatus: getInviteStatus(invite),
        }))
        .filter((invite) => invite.name && !isPlaceholderInviteName(invite.name)),
      joinedIds,
    );
    const waiting = waitingSummary(contacts);
    const declined = declinedSummary(contacts);
    const contactedIds = new Set(contacts.map((contact) => String(contact.playerId)));
    const isInvited = (playerId) =>
      invitedPlayerIds.has(playerId) || alreadyInvitedIds.has(playerId) || contactedIds.has(String(playerId));
    const inMatch = (playerId) => joinedIds.some((id) => idsMatch(id, playerId));
    const phone = phoneFromQuery(inviteQuery);
    const results = inviteResults.filter((player) => !inMatch(Number(player.user_id ?? player.id)));
    const invite = async (player) => {
      await handleInviteSuggested(player);
      await reloadMatchQuietly();
    };
    const invitePhone = async () => {
      if (!phone || phoneInviting) return;
      setPhoneInviting(true);
      try {
        await sendInvites(matchId, { playerIds: [], phoneNumbers: [phone] });
        onToast?.("Invite texted.");
        setInviteQuery("");
        await reloadMatchQuietly();
      } catch (error) {
        onToast?.(error?.message || "Couldn't text the invite. Please try again.", "error");
      } finally {
        setPhoneInviting(false);
      }
    };
    const playerRow = (player, reason) => {
      const playerId = Number(player.user_id ?? player.id);
      const name = player.full_name || getPlayerSearchName(player);
      const invited = isInvited(playerId);
      return (
        <li key={playerId} className="md-player">
          <Avatar name={name} src={player.profile_picture} id={playerId} size={36} decorative />
          <span className="md-player__text">
            <span className="md-player__name">{name}</span>
            {reason ? <span className="md-player__sub">{reason}</span> : null}
          </span>
          <button
            type="button"
            className="md-invite-btn"
            onClick={() => void invite(player)}
            disabled={invited || invitingPlayerId === playerId}
          >
            {invited ? "Invited" : invitingPlayerId === playerId ? "Sending…" : "Invite"}
          </button>
        </li>
      );
    };
    // Heads-up texts are for open matches only (the API's rule); a private match just invites.
    const textGroupAvailable = isOpenMatch;
    const tab = textGroupAvailable ? fillTab : "invite";

    return (
      <section id="match-fill" className="md-fill" aria-labelledby="md-fill-title">
        <h2 id="md-fill-title" className="md-fill__title">
          Fill your match
        </h2>
        {textGroupAvailable ? (
          <div role="tablist" aria-label="How to fill" className="md-tabs">
            <button type="button" role="tab" aria-selected={tab === "invite"} className="md-tabs__tab" onClick={() => setFillTab("invite")}>
              Invite players
            </button>
            <button type="button" role="tab" aria-selected={tab === "text"} className="md-tabs__tab" onClick={() => setFillTab("text")}>
              Text a group
            </button>
          </div>
        ) : null}
        <div className="md-fill__card">
          {tab === "invite" ? (
            <>
              <div className="md-fill__search">
                <input
                  type="search"
                  value={inviteQuery}
                  onChange={(event) => setInviteQuery(event.target.value)}
                  placeholder="Search name or phone number"
                  aria-label="Search name or phone number"
                />
              </div>
              {phone ? (
                <ul className="md-fill__list">
                  <li className="md-player">
                    <span className="md-player__text">
                      <span className="md-player__name">{formatPhoneDisplay(phone) || phone}</span>
                      <span className="md-player__sub">Text them an invite with the match link</span>
                    </span>
                    <button type="button" className="md-invite-btn" onClick={() => void invitePhone()} disabled={phoneInviting}>
                      {phoneInviting ? "Sending…" : "Invite"}
                    </button>
                  </li>
                </ul>
              ) : inviteQuery.trim().length >= 2 ? (
                results.length ? (
                  <ul className="md-fill__list">{results.map((player) => playerRow(player, null))}</ul>
                ) : (
                  <p className="md-fill__empty">No players found. Try a phone number to text an invite.</p>
                )
              ) : suggested.length ? (
                <>
                  <p className="md-fill__label">Suggested</p>
                  <ul className="md-fill__list">
                    {suggested.slice(0, 5).map((player) => playerRow(player, shortReasons(player.reasons)))}
                  </ul>
                </>
              ) : null}
              <div className="md-fill__more">
                <button
                  type="button"
                  className="md-link"
                  onClick={() => setAddWithoutAskingOpen((open) => !open)}
                  aria-expanded={addWithoutAskingOpen}
                >
                  {addWithoutAskingOpen ? "Hide add without asking" : "Add someone without asking"}
                </button>
                {canManageInvites ? (
                  <button type="button" className="md-link" onClick={handleManageInvites}>
                    Groups and contacts
                  </button>
                ) : null}
              </div>
              {addWithoutAskingOpen && match?.id ? (
                <div className="md-fill__add">
                  <AddConnectionsSection matchId={match.id} onAdded={reloadMatchQuietly} onToast={onToast} embedded />
                </div>
              ) : null}
            </>
          ) : (
            <div className="md-fill__text">
              <p className="md-fill__hint">A heads-up text with the match link. It doesn&apos;t hold a spot: first to join gets it.</p>
              <div className="md-fill__search md-fill__search--flush">
                <input
                  type="search"
                  value={notifySearch}
                  onChange={(event) => setNotifySearch(event.target.value)}
                  placeholder="Search players to text"
                  aria-label="Search players to text"
                />
              </div>
              {notifyResults.length > 0 ? (
                <ul className="md-fill__list">
                  {notifyResults.map((player) => {
                    const id = Number(player.user_id ?? player.id);
                    const name = getPlayerSearchName(player);
                    return (
                      <li key={id || name} className="md-player">
                        <Avatar name={name} src={player.profile_picture} id={id} size={36} decorative />
                        <span className="md-player__text">
                          <span className="md-player__name">{name}</span>
                        </span>
                        <button type="button" className="md-invite-btn" onClick={() => handleAddNotifyPlayer(player)}>
                          Add
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
              {notifySelected.length > 0 ? (
                <div className="md-fill__chips">
                  {notifySelected.map((player) => {
                    const id = Number(player.user_id ?? player.id);
                    const name = getPlayerSearchName(player);
                    return (
                      <span key={id || name} className="md-fill__chip">
                        {name}
                        <button
                          type="button"
                          aria-label={`Don't text ${name}`}
                          onClick={() => setNotifySelected((prev) => prev.filter((item) => normalizePlayerId(item) !== id))}
                        >
                          <X className="h-3 w-3" aria-hidden />
                        </button>
                      </span>
                    );
                  })}
                </div>
              ) : null}
              <button
                type="button"
                className="md-btn md-btn--primary"
                onClick={handleSendNotifications}
                disabled={notifySelected.length === 0 || notifySending}
              >
                {notifySending
                  ? "Sending…"
                  : notifySelected.length
                    ? `Text ${notifySelected.length} player${notifySelected.length === 1 ? "" : "s"}`
                    : "Pick players to text"}
              </button>
            </div>
          )}
          {contacts.length > 0 ? (
            <div className="md-fill__status">
              <button
                type="button"
                className="md-fill__status-line"
                onClick={() => setContactsOpen((open) => !open)}
                aria-expanded={contactsOpen}
              >
                <span className="md-fill__status-text">
                  {waiting ? (
                    <span>
                      <b>Texted, no reply yet:</b> {waiting}
                    </span>
                  ) : (
                    <b>Everyone you contacted has replied</b>
                  )}
                  {declined ? (
                    <span className="md-fill__declined">
                      <b>Declined:</b> {declined}
                    </span>
                  ) : null}
                </span>
                <ChevronRight className={`h-4 w-4 flex-none text-slate-400 transition ${contactsOpen ? "rotate-90" : ""}`} aria-hidden />
              </button>
              {contactsOpen ? (
                <ul className="md-fill__list md-fill__list--contacts">
                  {contacts.map((contact) => (
                    <li key={contact.key} className="md-player">
                      <Avatar name={contact.name} src={contact.photo} id={contact.playerId} size={32} decorative />
                      <span className="md-player__text">
                        <span className="md-player__name">{contact.name}</span>
                      </span>
                      <span className={`md-status-pill md-status-pill--${contact.status}`}>{CONTACT_STATUS_LABELS[contact.status]}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    );
  };

  // The /matches/:id page: the group lesson page's layout, details on the left and the
  // player's or host's main action on the right (first, on a phone).
  const renderPageView = () => {
    const whenParts = matchWhenParts(match);
    const venueName = matchVenueName(match);
    // The venue link: down to the Where section, or the map when there isn't one yet.
    const goToWhere = () => {
      const where = document.getElementById("match-where");
      if (where) {
        where.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const address = match.location_text || match.location || "";
      if (address) window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, "_blank", "noopener");
    };
    const hostLine = isHost ? "Hosted by you" : `Hosted by ${hostName}`;
    // "Message all": everyone in the match whose number the viewer may see, but themselves.
    const messageRecipients =
      (isHost || isJoined) && !isArchived && !isCancelled
        ? playersList
            .filter((player) => !idsMatch(player.playerId, currentUser?.id))
            .map((player) => ({ player, number: normalizePhoneValue(getParticipantPhone(player.participant)) }))
            .filter(({ number }) => Boolean(number))
            .map(({ player, number }) => ({ key: String(player.id), name: player.name, number, photo: player.avatar || null, id: player.playerId ?? null }))
        : [];
    // The status card's faces: the host first, then everyone in, in the order they joined.
    const statusPlayers = [...playersList]
      .sort((a, b) => Number(b.isHost) - Number(a.isHost))
      .map((player) => ({ key: String(player.id), name: player.name, photo: player.avatar || null, id: player.playerId ?? null }));
    // "Fill the last spot": down to the ways to fill it, or the invite screen when there are none here.
    const goToFill = () => {
      const fill = document.getElementById("match-fill") || document.getElementById("match-fill-more");
      if (fill) fill.scrollIntoView({ behavior: "smooth", block: "start" });
      else handleManageInvites();
    };
    const otherPlayers = Math.max(committedCount - 1, 0);
    const noOneJoined = showFillSuggestions && otherPlayers === 0;
    const players = suggestedPlayers.filter(
      (player) => !participants.some((p) => idsMatch(getParticipantPlayerId(p), player.user_id ?? player.id)),
    );
    const spotsLabel = unresolvedSinglesSlot
      ? "1 singles slot"
      : remainingSpots === null
        ? null
        : remainingSpots === 0
          ? "Match is full"
          : `${remainingSpots} spot${remainingSpots === 1 ? "" : "s"} open`;
    const fillPercent =
      Number.isFinite(capacityLimit) && capacityLimit > 0
        ? Math.min(100, Math.round((committedCount / capacityLimit) * 100))
        : null;
    const sectionLabel = "mb-2.5 text-sm font-semibold text-slate-700";
    const listCard = "divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white";
    const initials = (name) => getAvatarInitials(name || "");

    return (
      <div className="mx-auto w-full max-w-[1120px] px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
        {messageAllOpen && messageRecipients.length > 0 ? (
          <MessageAllSheet recipients={messageRecipients} onClose={() => setMessageAllOpen(false)} />
        ) : null}
        {/* Desktop: back on the left, the host's "•••" on the right (phones have both in the bar). */}
        <div className="mb-5 hidden items-center justify-between sm:flex">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </button>
          {isHost && !isArchived && !isCancelled ? (
            <MatchMoreMenu onEdit={handleStartEdit} onCancel={() => handleCancelMatch()} />
          ) : null}
        </div>

        {/* The format as the title, when (and how long), the venue (to the Where section), then
            chips: the forecast, level, who can join and who brings balls. */}
        <header className="md-top mb-5 sm:mb-6">
          <h1 id="match-details-heading" className="md-title">
            {matchFormatTitle(match)}
          </h1>
          {whenParts ? (
            <p className="md-when">
              {whenParts.when}
              {whenParts.length ? <span className="md-when__length"> · {whenParts.length}</span> : null}
            </p>
          ) : headerDateTimeLabel ? (
            <p className="md-when">{headerDateTimeLabel}</p>
          ) : null}
          {venueName ? (
            <button type="button" className="md-venue" onClick={goToWhere}>
              {venueName}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
          {isHost ? null : <p className="md-host-line">{hostLine}</p>}
          <div className="md-chips">
            {!isArchived && !isCancelled ? <MatchWeatherChip match={match} /> : null}
            <span className="md-chip">{ntrpLabel(match) || "All levels"}</span>
            <span className="md-chip">{isPrivate ? "Private match" : isHiddenMatch ? "Link-only match" : "Open match"}</span>
            {genderDisplay && genderDisplay !== "Any" ? <span className="md-chip">{genderDisplay}</span> : null}
            {verifiedOnly ? <span className="md-chip">Verified ratings only</span> : null}
            {ballsLabel(ballsDisplay) ? <span className="md-chip">{ballsLabel(ballsDisplay)}</span> : null}
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <aside className="flex flex-col gap-3 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
            {isHost && !isArchived && !isCancelled ? (
              <MatchStatusCard
                players={statusPlayers}
                count={committedCount}
                limit={Number.isFinite(capacityLimit) && capacityLimit > 0 ? capacityLimit : null}
                open={unresolvedSinglesSlot ? 1 : openSpotCount}
                waiting={
                  waitlistState.count > 0
                    ? {
                        count: waitlistState.count,
                        onClick:
                          waitlistEntries.length > 0
                            ? () =>
                                document
                                  .getElementById(MATCH_WAITLIST_ID)
                                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
                            : null,
                      }
                    : null
                }
                primary={
                  openSpotCount > 0 && canManageInvites
                    ? { label: fillLabel(openSpotCount), onClick: goToFill }
                    : messageRecipients.length > 0
                      ? {
                          label: "Message players",
                          icon: <MessageCircle className="h-4 w-4" aria-hidden />,
                          onClick: () => setMessageAllOpen(true),
                        }
                      : null
                }
                calendar={
                  eventDetails ? (
                    <AddToCalendarMenu match={match} link={shareLink || buildMatchShareUrl(match.id)} variant="soft" />
                  ) : null
                }
                copy={
                  isOpenMatch
                    ? { label: shareCopied ? "Link copied" : "Copy link", onClick: handleCopyShareLink, disabled: !shareLinkReady }
                    : null
                }
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_4px_16px_rgba(16,24,40,0.06)]">
                <p className={sectionLabel}>{isJoined ? "You're playing" : "This match"}</p>
                {(spotsLabel || waitlistState.count > 0) && (
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    {spotsLabel && <p className="text-2xl font-bold text-slate-900">{spotsLabel}</p>}
                    {/* The count is public; the names are the host's, so only the host gets a
                        link down to them. */}
                    {waitlistState.count > 0 &&
                      (isHost && waitlistEntries.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            document
                              .getElementById(MATCH_WAITLIST_ID)
                              ?.scrollIntoView({ behavior: "smooth", block: "start" })
                          }
                          className="text-sm font-semibold text-violet-700 hover:text-violet-800"
                        >
                          {waitlistState.count} waiting ›
                        </button>
                      ) : (
                        <p className="text-sm font-semibold text-slate-600">{waitlistState.count} waiting</p>
                      ))}
                  </div>
                )}
                {fillPercent !== null && (
                  <div className="mb-4 mt-3 h-2 rounded-full bg-slate-100" aria-hidden>
                    <div className="h-2 rounded-full bg-violet-500" style={{ width: `${fillPercent}%` }} />
                  </div>
                )}
                <div className="mt-4">{renderPrimaryActions()}</div>
              </div>
            )}
            {!isHost && eventDetails && isJoined && (
              <AddToCalendarMenu match={match} link={shareLink || buildMatchShareUrl(match.id)} />
            )}
          </aside>

          <section className="flex min-w-0 flex-col gap-7 lg:col-start-1 lg:row-start-1">
            {renderStatusNotices()}

            {status === "success" && !isHost && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5">
                <p className="text-[15px] font-semibold text-emerald-900">You're in</p>
                <p className="mt-0.5 text-sm text-emerald-800">
                  We'll email a confirmation and let {hostName.split(" ")[0]} know.
                </p>
              </div>
            )}

            {status === "success" && !isHost && match?.id && (
              <MatchLevelPrompt matchId={match.id} variant="card" onSaved={reloadMatchQuietly} />
            )}

            {noOneJoined && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5">
                <p className="text-[15px] font-semibold text-amber-900">No one has joined yet</p>
                <p className="mt-0.5 text-sm text-amber-800">
                  Invite one of the players below, or share the link.
                </p>
              </div>
            )}

            {renderEditControls({ formOnly: true })}
            {renderOfferedSlotSummary()}
            {isHost && match?.id && !isArchived && !isCancelled && (
              <TimeSuggestionsSection match={match} onAccepted={reloadMatchQuietly} onToast={onToast} />
            )}

            {/* Where: the map, the place, the host's note and directions (the top's venue link
                scrolls here). */}
            <MatchWhere
              match={match}
              note={typeof match.notes === "string" && match.notes.trim() ? match.notes.trim() : null}
              noteLabel={isHost ? undefined : `Note from ${hostName.split(" ")[0]}`}
            />

            <section aria-labelledby="md-whos-playing">
              <div className="md-section-head">
                <h2 id="md-whos-playing">
                  Who&apos;s playing
                  {Number.isFinite(capacityLimit) && ` · ${committedCount} of ${capacityLimit}`}
                </h2>
                {messageRecipients.length > 0 ? (
                  <button type="button" className="md-link" onClick={() => setMessageAllOpen(true)}>
                    Message all
                  </button>
                ) : null}
              </div>
              {renderPlayers()}
              {/* Who the host has invited and hasn't heard back from, once the match is full (while
                  spots are open, Fill your match's status line says it). Only the host sees them. */}
              {isHost && invitedRows.length > 0 && openSpotCount === 0 && (
                <ul className={`mt-2 ${listCard}`} aria-label="Invited">
                  {invitedRows.map((invite) => (
                    <li key={invite.key} className="flex items-center gap-3 px-3 py-2.5">
                      <PlayerAvatar
                        name={invite.name}
                        imageUrl={invite.avatar}
                        fallback={initials(invite.name)}
                        variant="indigo"
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{invite.name}</p>
                        <p className="text-xs text-slate-500">Invited · waiting for reply</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {waitlistEntries.length > 0 && <div className="mt-3">{renderWaitlist()}</div>}
            </section>

            {isHost && !isArchived && !isCancelled && openSpotCount > 0 && renderFillYourMatch(players)}
            {!isHost && renderFillSections()}
            {!isHost && renderShareSection()}
          </section>
        </div>
      </div>
    );
  };

  const renderSuccessView = () => (
    <div className="flex flex-col gap-5 sm:gap-6">
      <div className="flex flex-col gap-3 border-b border-gray-100 pb-5 sm:gap-4">
        <div className="flex items-center gap-3">
          <PlayerAvatar
            name={hostName}
            imageUrl={hostAvatar}
            fallback={getAvatarInitials(hostName)}
            size="lg"
            variant="emerald"
          />
          <div>
            <h2 id="match-details-heading" className="text-xl font-black text-gray-900">
              Match Details
            </h2>
            <p className="text-sm font-semibold text-gray-500">Hosted by {hostName}</p>
          </div>
        </div>
        {headerChips}
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-3 sm:p-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="text-sm font-semibold text-emerald-800">
            <p className="font-black text-emerald-900">You're in!</p>
            <p>We'll email a confirmation and notify the organizer.</p>
          </div>
        </div>
        {match?.id && (
          <MatchLevelPrompt matchId={match.id} variant="card" onSaved={reloadMatchQuietly} />
        )}
      </div>

      {renderOfferedSlotSummary()}

      <section className="rounded-2xl bg-gray-50 p-3 sm:p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100">
            <MapPin className="h-5 w-5 text-red-600" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-black text-gray-900">Location</p>
            {match.location_text || match.location ? (
              <p className="text-sm font-semibold text-gray-700">
                {match.map_url || match.mapUrl ? (
                  <a
                    href={match.map_url || match.mapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-600 underline-offset-2 hover:underline"
                  >
                    {match.location_text || match.location}
                  </a>
                ) : (
                  match.location_text || match.location
                )}
              </p>
            ) : (
              <p className="text-sm font-semibold text-gray-500">Location coming soon</p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-2xl bg-gray-50 p-3 sm:p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100">
            <Trophy className="h-5 w-5 text-amber-600" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-black text-gray-900">Match Type</p>
            <p className="text-sm font-semibold text-gray-700">
              {match.match_format || match.format || "Details coming soon"}
            </p>
            {suggestedSkillLevel && (
              <p className="text-xs font-semibold text-gray-500">
                {isOpenMatch ? "Suggested level" : "Skill level"}: {suggestedSkillLevel}
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-2.5 sm:space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-emerald-500" />
          <p className="text-sm font-black text-gray-900">
            Players
            {Number.isFinite(capacityLimit) && ` (${capacityLimit} max)`}
          </p>
          {waitlistState.count > 0 && (
            <span className="ml-auto rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-700">
              {formatWaitlistCount(waitlistState.count)}
            </span>
          )}
        </div>
        {renderPlayers()}
      </section>

      {isOpenMatch && !isHost && (
        <section className="space-y-3 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
          <div className="flex items-center gap-2 text-sm font-black text-emerald-900">
            <Share2 className="h-4 w-4" />
            Invite other players
          </div>
          <p className="text-xs font-semibold text-emerald-700">
            Share this match link with tennis friends so they can grab a spot before it fills up.
          </p>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-white px-3 py-2 text-xs font-semibold text-gray-600">
              <span className="flex-1 truncate font-mono text-gray-700">
                {shareLoading
                  ? "Generating share link..."
                  : shareLinkReady
                  ? shareLink
                  : "Share link unavailable"}
              </span>
              <button
                type="button"
                onClick={shareLinkReady ? handleCopyShareLink : handleRefreshShareLink}
                disabled={shareLoading || (!shareLinkReady && !shareError)}
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-black text-white shadow-sm transition-all hover:shadow disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Copy className="h-3.5 w-3.5" />
                {shareCopied ? "Copied!" : shareLinkReady ? "Copy" : "Retry"}
              </button>
            </div>
            {!shareLoading && shareError && (
              <div className="flex items-start justify-between gap-2 text-xs font-semibold text-rose-600">
                <span className="flex-1">{shareError}</span>
                <button type="button" onClick={handleRefreshShareLink} className="text-rose-600 underline-offset-2 hover:underline">
                  Try again
                </button>
              </div>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={handleShareSms}
              disabled={!shareLinkReady}
              className="flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-emerald-700 shadow-sm transition-all hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <MessageCircle className="h-4 w-4" />
              Text link
            </button>
            <button
              type="button"
              onClick={handleShareWhatsApp}
              disabled={!shareLinkReady}
              className="flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-emerald-700 shadow-sm transition-all hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={handleShareEmail}
              disabled={!shareLinkReady}
              className="flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-emerald-700 shadow-sm transition-all hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Mail className="h-4 w-4" />
              Email invite
            </button>
          </div>
        </section>
      )}

      {match.notes && (
        <section className="rounded-2xl border border-gray-100 bg-white p-3 sm:p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100">
              <FileText className="h-5 w-5 text-indigo-600" />
            </div>
            <div>
              <p className="text-sm font-black text-gray-900">Notes from Organizer</p>
              <p className="mt-1 text-sm font-semibold text-gray-600">{match.notes}</p>
            </div>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-gray-100 bg-white p-3 sm:p-4">
        <p className="text-sm font-black text-gray-900">What happens next</p>
        <ul className="mt-3 space-y-2 text-sm font-semibold text-gray-600">
          <li className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 text-emerald-500" />
            You'll receive an email confirmation shortly.
          </li>
          <li className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 text-emerald-500" />
            We'll remind you 24 hours before the match.
          </li>
          <li className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 text-emerald-500" />
            The organizer is notified you're in.
          </li>
        </ul>
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-3 sm:p-4">
        <p className="text-sm font-black text-gray-900">Add to calendar</p>
        <div className="mt-3 grid grid-cols-1 gap-3 text-sm font-semibold sm:grid-cols-2">
          <button
            type="button"
            onClick={() => handleCalendarAction("google")}
            className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-gray-700 transition-colors hover:bg-gray-50"
          >
            <Calendar className="h-4 w-4" /> Google
          </button>
          <button
            type="button"
            onClick={() => handleCalendarAction("outlook")}
            className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-gray-700 transition-colors hover:bg-gray-50"
          >
            <Calendar className="h-4 w-4" /> Outlook
          </button>
          <button
            type="button"
            onClick={() => handleCalendarAction("ics")}
            className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-gray-700 transition-colors hover:bg-gray-50"
          >
            <ClipboardList className="h-4 w-4" /> .ics File
          </button>
          <button
            type="button"
            onClick={handleSmsReminder}
            className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-3 text-gray-700 transition-colors hover:bg-gray-50"
          >
            <MessageCircle className="h-4 w-4" /> SMS Reminder
          </button>
        </div>
      </section>

      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3">
        <button
          type="button"
          onClick={handleLeaveMatch}
          disabled={leaving || isArchived || isCancelled}
          className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {leaving ? "Leaving match..." : "Leave this match"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 px-4 py-3 text-sm font-black text-white shadow-lg transition-all hover:shadow-xl"
        >
          Back to matches
        </button>
      </div>
    </div>
  );

  if (isPageLayout) {
    return (
      <>
        {renderPageView()}
        {confirmCancelOpen ? (
          <ConfirmSheet
            title="Cancel this match?"
            body="We'll let your players know it's off and take it off the match listings."
            confirmLabel="Cancel match"
            busyLabel="Cancelling…"
            busy={cancellingMatch}
            onConfirm={() => handleCancelMatch({ confirmed: true })}
            onClose={() => setConfirmCancelOpen(false)}
          />
        ) : null}
      </>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[180] flex items-stretch justify-center overflow-y-auto bg-slate-950/70 px-0 py-0 backdrop-blur-sm supports-[backdrop-filter]:bg-slate-950/60 sm:items-center sm:px-4 sm:py-10"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-details-heading"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div className="relative flex w-full flex-col bg-white shadow-2xl sm:w-full sm:max-w-xl sm:max-h-[calc(100vh-3rem)] sm:overflow-hidden sm:rounded-3xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white text-gray-600 shadow hover:text-gray-900"
          aria-label="Close match details"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="flex-1 bg-slate-50 px-5 pb-8 pt-14 sm:overflow-y-auto sm:bg-white sm:px-8 sm:pb-6 sm:pt-12">
          <div className="mx-auto w-full max-w-2xl">
            {status === "success" ? renderSuccessView() : renderDefaultView()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default MatchDetailsModal;
