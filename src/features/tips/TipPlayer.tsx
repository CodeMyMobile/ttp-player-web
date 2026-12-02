import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import { ChevronDown, ChevronUp, Play, Share, Volume2, VolumeX, X } from "lucide-react";

import { recordTipView, type Tip } from "../../api/tips";
import { getStoredAuthToken } from "../../services/authToken";
import { Avatar } from "../../components/Avatar";
import { takeTipOpener } from "./tipOverlay";
import { categoryLabel, durationLabel, FORMAT_LABELS, tipFormat } from "./tipsModel";
import { updateTipProgress } from "./useTips";
import "./TipPlayer.css";

const COMPLETE_AT = 0.8;
const SWIPE_PX = 60;

const shareUrl = (slug: string) => `${window.location.origin}${window.location.pathname}#/tips/${slug}`;

/**
 * The full-screen tip player: the video edge to edge, starting muted (playsinline). Swipe up
 * or down (or the arrows at the right edge on a desktop, or the arrow keys) for the next or
 * previous tip in the Quick tips order. Close (top left), sound, Share (the tip's link).
 * Page scrolling is locked while it's open; closing gives focus back to what opened it.
 * Signed in, a play is recorded when it starts and again at 80% watched.
 */
export function TipPlayer({
  tips,
  slug,
  onClose,
  onSlug,
}: {
  tips: Tip[];
  slug: string;
  onClose: () => void;
  /** Another tip (swipe): replaces this one in the URL. */
  onSlug: (slug: string) => void;
}) {
  const index = tips.findIndex((tip) => tip.slug === slug);
  const tip = index >= 0 ? tips[index] : null;
  const videoRef = useRef<HTMLVideoElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [note, setNote] = useState("");
  const sent = useRef<{ slug: string; start: boolean; complete: boolean }>({ slug: "", start: false, complete: false });
  const touchY = useRef<number | null>(null);
  const signedIn = Boolean(getStoredAuthToken());

  // Lock the page behind; give focus back to the opener on close.
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      const opener = takeTipOpener();
      if (opener && opener.isConnected) setTimeout(() => opener.focus(), 0);
    };
  }, []);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, slug]);

  const go = useCallback(
    (step: number) => {
      const next = tips[index + step];
      if (next) onSlug(next.slug);
    },
    [index, onSlug, tips],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowDown" || event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowUp" || event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose]);

  const record = (event: "start" | "complete") => {
    if (!tip || !signedIn) return;
    void recordTipView(tip.slug, event).then((progress) => updateTipProgress(tip.slug, progress));
  };

  const onPlaying = () => {
    setPaused(false);
    if (!tip) return;
    if (sent.current.slug !== tip.slug) sent.current = { slug: tip.slug, start: false, complete: false };
    if (!sent.current.start) {
      sent.current.start = true;
      record("start");
    }
  };

  const onTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !tip || !video.duration || sent.current.complete || sent.current.slug !== tip.slug) return;
    if (video.currentTime / video.duration >= COMPLETE_AT) {
      sent.current.complete = true;
      record("complete");
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) void video.play().catch(() => setPaused(true));
    else video.pause();
  };

  const share = async () => {
    if (!tip) return;
    const url = shareUrl(tip.slug);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: tip.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setNote("Link copied");
      setTimeout(() => setNote(""), 2000);
    } catch (error) {
      if ((error as { name?: string })?.name !== "AbortError") setNote("Couldn't share. Try again.");
    }
  };

  const onTouchStart = (event: TouchEvent) => {
    touchY.current = event.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchY.current;
    touchY.current = null;
    const end = event.changedTouches[0]?.clientY;
    if (start === null || end === undefined) return;
    if (start - end > SWIPE_PX) go(1);
    else if (end - start > SWIPE_PX) go(-1);
  };

  const meta = tip
    ? [...new Set([FORMAT_LABELS[tipFormat(tip)], categoryLabel(tip.category), durationLabel(tip.duration_seconds)].filter(Boolean))].join(" · ")
    : "";

  return (
    <div
      className="tip-player"
      role="dialog"
      aria-modal="true"
      aria-label={tip ? `Tip: ${tip.title}` : "Tip"}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {tip ? (
        <video
          key={tip.slug}
          ref={videoRef}
          className="tip-player__video"
          src={tip.video_url}
          poster={tip.poster_url}
          autoPlay
          muted
          playsInline
          preload="auto"
          onClick={togglePlay}
          onPlaying={onPlaying}
          onPause={() => setPaused(true)}
          onEnded={() => setPaused(true)}
          onTimeUpdate={onTimeUpdate}
        />
      ) : (
        <p className="tip-player__missing">That tip isn&apos;t here any more.</p>
      )}

      <div className="tip-player__top">
        <button ref={closeRef} type="button" className="tip-player__btn" onClick={onClose} aria-label="Close">
          <X size={22} aria-hidden="true" />
        </button>
        {tip ? (
          <div className="tip-player__top-right">
            <button
              type="button"
              className="tip-player__btn"
              onClick={() => setMuted((value) => !value)}
              aria-label={muted ? "Turn sound on" : "Turn sound off"}
              aria-pressed={!muted}
            >
              {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
            </button>
            <button type="button" className="tip-player__btn" onClick={() => void share()} aria-label="Share tip">
              <Share size={20} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      {tip && paused ? (
        <button type="button" className="tip-player__play" onClick={togglePlay} aria-label={`Play ${tip.title}`}>
          <Play size={30} fill="currentColor" aria-hidden="true" />
        </button>
      ) : null}

      {/* Desktop: previous and next at the right edge. */}
      {tip ? (
        <div className="tip-player__edge">
          <button type="button" className="tip-player__btn" onClick={() => go(-1)} disabled={index <= 0} aria-label="Previous tip">
            <ChevronUp size={22} aria-hidden="true" />
          </button>
          <button type="button" className="tip-player__btn" onClick={() => go(1)} disabled={index >= tips.length - 1} aria-label="Next tip">
            <ChevronDown size={22} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {tip ? (
        <div className="tip-player__caption">
          {meta ? <p className="tip-player__meta">{meta}</p> : null}
          <h2 className="tip-player__title">{tip.title}</h2>
          {tip.summary ? <p className="tip-player__summary">{tip.summary}</p> : null}
          {tip.coach ? (
            <p className="tip-player__coach">
              <Avatar name={tip.coach.name} src={tip.coach.photo_url} id={tip.coach.id} size={24} decorative />
              <span>{tip.coach.name}</span>
            </p>
          ) : null}
          <p className="tip-player__count" aria-live="polite">
            {note || `${index + 1} of ${tips.length}`}
          </p>
        </div>
      ) : null}
    </div>
  );
}
