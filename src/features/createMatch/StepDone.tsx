import { useMemo, useState } from "react";
import { Calendar, Check, Coins } from "lucide-react";

import type { MatchCreateContext } from "../../api/matchCreate";
import { useHomeTips } from "../../components/homeV3/TipsRow";
import { tipTeaser } from "../tips/tipsModel";
import { isTipsEnabled } from "../../utils/featureFlags";
import { googleCalendarUrl, icsContent, matchCalendarEvent } from "../matchDetails/matchDetailsModel";
import { combineIcs, postedPointsCard, postedSummary, type FormatKey, type MatchDraft } from "./createMatchModel";
import { Avatar } from "../../components/Avatar";
import { inviteeKey, inviteeLabel, type Invitee } from "./inviteModel";
import type { Tip } from "../../api/tips";

export interface PostedMatch {
  id: number;
  /** The row POST /matches answered with. */
  match: Record<string, unknown>;
  shareUrl: string | null;
  /** Private: who the invites went to, and any that didn't go. */
  sent: Invitee[];
  failed: Invitee[];
  /** "Doubles · Sat, Dec 5 · 3:00–5:00 PM", for the list when several were posted. */
  label: string;
}

const downloadIcs = (content: string, filename: string) => {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * "Match posted" (docs/SheetDone.dc.html): the tick and summary, Add to calendar, Invite
 * players / Share link, a tip before the match (the Up next teaser's rule), and the points
 * card with this month's progress.
 */
export function StepDone({
  posted,
  draft,
  hostLevel,
  context,
  onInvite,
  onTip,
  onPointsHelp,
  onRetry,
  retrying,
}: {
  posted: PostedMatch;
  draft: MatchDraft;
  hostLevel: number | null;
  context: MatchCreateContext | null;
  onInvite: () => void;
  onTip: (tip: Tip, opener: HTMLElement) => void;
  onPointsHelp: () => void;
  /** Sends the invites that didn't go again. */
  onRetry: () => void;
  retrying: boolean;
}) {
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [summaryLine, placeLine] = postedSummary(draft, hostLevel);
  const event = matchCalendarEvent(posted.match, posted.shareUrl);
  const points = postedPointsCard(context?.points, draft.format);
  const tips = useHomeTips(isTipsEnabled());
  const teaser = useMemo(() => {
    const startsAt = Date.parse(String(posted.match.start_date_time ?? ""));
    return tipTeaser(
      { source: "match", startsAt: Number.isFinite(startsAt) ? startsAt : null, matchFormat: posted.match.match_format },
      tips,
    );
  }, [posted.match, tips]);

  const share = async () => {
    const url = posted.shareUrl;
    if (!url) return;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: "Join my match", text: summaryLine, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied");
    } catch (error) {
      if ((error as { name?: string })?.name !== "AbortError") setShareNote("Couldn't share. Copy the link from the match page.");
    }
  };

  return (
    <div className="nm-when nm-done">
      <div className="nm-done__hero">
        <span className="nm-done__tick" aria-hidden="true">
          <Check size={28} strokeWidth={3} />
        </span>
        <p className="nm-done__summary">
          {summaryLine}
          <br />
          {placeLine}
        </p>
      </div>

      {event ? (
        <div className="nm-group">
          <p className="nm-group__label">Add to your calendar</p>
          <div className="nm-row">
            <button type="button" className="nm-soft-btn" onClick={() => downloadIcs(icsContent(event), `match-${posted.id}.ics`)}>
              <Calendar size={16} aria-hidden="true" />
              Apple
            </button>
            <a className="nm-soft-btn" href={googleCalendarUrl(event)} target="_blank" rel="noreferrer">
              <Calendar size={16} aria-hidden="true" />
              Google
            </a>
            <button type="button" className="nm-soft-btn" onClick={() => downloadIcs(icsContent(event), `match-${posted.id}.ics`)}>
              <Calendar size={16} aria-hidden="true" />
              Outlook
            </button>
          </div>
        </div>
      ) : null}

      {posted.sent.length ? (
        <div className="nm-sent">
          <span className="nm-faces" aria-hidden="true">
            {posted.sent.slice(0, 5).map((invitee) => (
              <Avatar
                key={inviteeKey(invitee)}
                name={invitee.kind === "player" ? invitee.name : invitee.firstName}
                src={invitee.kind === "player" ? invitee.avatarUrl : null}
                id={invitee.kind === "player" ? invitee.id : invitee.phone}
                size={28}
                decorative
              />
            ))}
          </span>
          <span className="nm-sent__text">
            {posted.sent.length} invite{posted.sent.length === 1 ? "" : "s"} sent
          </span>
        </div>
      ) : null}
      {posted.failed.length ? (
        <div className="nm-failed nm-failed--warn" role="alert">
          <span className="nm-option__text">
            <span className="nm-person__name">
              {posted.failed.length === 1 ? "1 invite didn't send" : `${posted.failed.length} invites didn't send`}
            </span>
            <span className="nm-option__sub">{posted.failed.map(inviteeLabel).join(", ")}</span>
          </span>
          <button type="button" className="nm-chip-add" disabled={retrying} onClick={onRetry}>
            {retrying ? "Sending…" : "Try again"}
          </button>
        </div>
      ) : null}

      <div className="nm-group">
        <p className="nm-group__label">{posted.match.match_type === "private" ? "Invite more" : "Fill it faster"}</p>
        <div className="nm-row">
          <button type="button" className="nm-soft-btn nm-soft-btn--solid" onClick={onInvite}>
            Invite players
          </button>
          {posted.shareUrl ? (
            <button type="button" className="nm-soft-btn" onClick={() => void share()}>
              Share link
            </button>
          ) : null}
        </div>
        {shareNote ? (
          <p className="nm-help" role="status">
            {shareNote}
          </p>
        ) : null}
      </div>

      {teaser ? (
        <button type="button" className="nm-tip" onClick={(clickEvent) => onTip(teaser.tip, clickEvent.currentTarget)}>
          <img className="nm-tip__thumb" src={teaser.tip.thumb_url} alt="" width={30} height={53} />
          <span className="nm-tip__text">
            <span className="nm-tip__line">{teaser.line}</span>
            <span className="nm-tip__title">{teaser.tip.title}</span>
          </span>
          <svg className="nm-tip__play" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="currentColor" />
            <path d="M10 8l6 4-6 4z" fill="#fff" />
          </svg>
        </button>
      ) : null}

      {points ? (
        <div className="nm-pts">
          <div className="nm-pts__head">
            <span className="nm-pts__icon" aria-hidden="true">
              <Coins size={20} />
            </span>
            <span className="nm-pts__text">
              <span className="nm-pts__title">{points.title}</span>
              <span className="nm-pts__value">{points.value}</span>
            </span>
          </div>
          <ul className="nm-pts__facts">
            <li>{points.needs}</li>
            <li>We'll text you when your points land</li>
          </ul>
          <div className="nm-pts__month">
            <span>{points.month}</span>
            {points.capped ? null : (
              <span
                className="nm-pts__bar"
                role="progressbar"
                aria-label="Hosted matches that earned points this month"
                aria-valuemin={0}
                aria-valuemax={points.cap}
                aria-valuenow={points.used}
              >
                <span style={{ width: `${(points.used / points.cap) * 100}%` }} />
              </span>
            )}
          </div>
          <button type="button" className="nm-pts__link" onClick={onPointsHelp}>
            How points work
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Several matches posted (or one repeated weekly): the list, each with View; one calendar file
 * for all of them (Apple, Outlook; Google takes one event per link, so it's on each match's
 * page); invites sent; anything that didn't post, to try again; and the points card.
 */
export function StepDoneAll({
  all,
  notPosted,
  format,
  context,
  onView,
  onPointsHelp,
  onRetryInvites,
  retryingInvites,
  onRetryPosts,
  retryingPosts,
}: {
  all: PostedMatch[];
  /** Labels of the matches that didn't post. */
  notPosted: string[];
  /** For the points card's player rule: the first match's format. */
  format: FormatKey | null;
  context: MatchCreateContext | null;
  onView: (id: number) => void;
  onPointsHelp: () => void;
  onRetryInvites: () => void;
  retryingInvites: boolean;
  onRetryPosts: () => void;
  retryingPosts: boolean;
}) {
  const files = all
    .map((posted) => matchCalendarEvent(posted.match, posted.shareUrl))
    .filter((event): event is NonNullable<typeof event> => Boolean(event))
    .map((event) => icsContent(event));
  const calendar = files.length ? combineIcs(files) : null;
  const sent = all.flatMap((posted) => posted.sent);
  const failedInvites = all.flatMap((posted) => posted.failed);
  const points = postedPointsCard(context?.points, format);

  return (
    <div className="nm-when nm-done">
      <div className="nm-done__hero">
        <span className="nm-done__tick" aria-hidden="true">
          <Check size={28} strokeWidth={3} />
        </span>
      </div>

      <ul className="nm-posted">
        {all.map((posted) => (
          <li key={posted.id} className="nm-posted__row">
            <span className="nm-posted__label">{posted.label}</span>
            <button type="button" className="nm-link" onClick={() => onView(posted.id)}>
              View
            </button>
          </li>
        ))}
      </ul>

      {notPosted.length ? (
        <div className="nm-failed nm-failed--warn" role="alert">
          <span className="nm-option__text">
            <span className="nm-person__name">{notPosted.length === 1 ? "1 match didn't post" : `${notPosted.length} matches didn't post`}</span>
            <span className="nm-option__sub">{notPosted.join("; ")}</span>
          </span>
          <button type="button" className="nm-chip-add" disabled={retryingPosts} onClick={onRetryPosts}>
            {retryingPosts ? "Posting…" : "Try again"}
          </button>
        </div>
      ) : null}

      {calendar ? (
        <div className="nm-group">
          <p className="nm-group__label">Add {all.length === 1 ? "it" : `all ${all.length}`} to your calendar</p>
          <div className="nm-row">
            <button type="button" className="nm-soft-btn" onClick={() => downloadIcs(calendar, "matches.ics")}>
              <Calendar size={16} aria-hidden="true" />
              Apple
            </button>
            <button type="button" className="nm-soft-btn" onClick={() => downloadIcs(calendar, "matches.ics")}>
              <Calendar size={16} aria-hidden="true" />
              Outlook
            </button>
          </div>
          <p className="nm-help">For Google Calendar, use Add to calendar on each match.</p>
        </div>
      ) : null}

      {sent.length ? (
        <p className="nm-sent">
          {sent.length} invite{sent.length === 1 ? "" : "s"} sent
        </p>
      ) : null}
      {failedInvites.length ? (
        <div className="nm-failed nm-failed--warn" role="alert">
          <span className="nm-option__text">
            <span className="nm-person__name">
              {failedInvites.length === 1 ? "1 invite didn't send" : `${failedInvites.length} invites didn't send`}
            </span>
            <span className="nm-option__sub">{Array.from(new Set(failedInvites.map(inviteeLabel))).join(", ")}</span>
          </span>
          <button type="button" className="nm-chip-add" disabled={retryingInvites} onClick={onRetryInvites}>
            {retryingInvites ? "Sending…" : "Try again"}
          </button>
        </div>
      ) : null}

      {points ? (
        <div className="nm-pts">
          <div className="nm-pts__head">
            <span className="nm-pts__icon" aria-hidden="true">
              <Coins size={20} />
            </span>
            <span className="nm-pts__text">
              <span className="nm-pts__title">{points.title.replace("for hosting", "for each one you host")}</span>
              <span className="nm-pts__value">{points.value}</span>
            </span>
          </div>
          <ul className="nm-pts__facts">
            <li>{points.needs}</li>
            <li>We'll text you when your points land</li>
          </ul>
          <div className="nm-pts__month">
            <span>{points.month}</span>
          </div>
          <button type="button" className="nm-pts__link" onClick={onPointsHelp}>
            How points work
          </button>
        </div>
      ) : null}
    </div>
  );
}
