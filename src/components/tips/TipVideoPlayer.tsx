import { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";
import "./TipVideoPlayer.css";

/**
 * A tip video: a plain MP4 from CloudFront (docs/tip-video-hosting.md in ttp-api), no HLS,
 * since clips are under a minute. Starts muted with its poster showing and only the metadata
 * loaded; tap to play or pause, and the corner button turns the sound on.
 *
 * `playsinline` keeps iOS from going full screen. `muted` is set on the element as well as the
 * prop, since React doesn't always reflect it as an attribute.
 */
export function TipVideoPlayer({
  src,
  poster,
  title,
  className = "",
}: {
  src: string;
  poster: string;
  /** For screen readers: "Split-step timing". */
  title: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      // A refused play (low power mode, say) just leaves the poster and the play button up.
      void video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  };

  return (
    <div className={`tip-video ${className}`.trim()}>
      <video
        ref={videoRef}
        className="tip-video__media"
        src={src}
        poster={poster}
        playsInline
        muted={muted}
        preload="metadata"
        aria-label={title}
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
      {!playing ? (
        <button type="button" className="tip-video__play" onClick={togglePlay} aria-label={`Play ${title}`}>
          <Play size={28} fill="currentColor" aria-hidden="true" />
        </button>
      ) : null}
      <button
        type="button"
        className="tip-video__sound"
        onClick={() => setMuted((value) => !value)}
        aria-label={muted ? "Turn sound on" : "Turn sound off"}
        aria-pressed={!muted}
      >
        {muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
