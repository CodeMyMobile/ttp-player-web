import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { RacketPlaceholder } from "../../restringing/rackets/RacketPlaceholder.jsx";
import type { ShopImageView } from "./shopImages";

/**
 * The racket's photos on its page (/shop/p/:slug): a swipe gallery built on CSS scroll-snap, each
 * photo in the 4:5 frame on white. Dots under it follow the scroll and can be tapped; arrow keys
 * move between photos while it has focus; arrow buttons on desktop. One photo → no dots or
 * arrows. The first photo loads straight away, the rest lazily.
 */
export default function ShopProductGallery({
  images,
  name,
  badge,
}: {
  images: ShopImageView[];
  /** "Solinco Blackout V2", for the gallery's label. */
  name: string;
  /** Laid over the photos (the "Picked by" badge). */
  badge?: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [current, setCurrent] = useState(0);
  const count = images.length;

  // A different set of photos (another racket) starts again at the first.
  const key = images.map((image) => image.src).join("|");
  useEffect(() => {
    setCurrent(0);
    trackRef.current?.scrollTo({ left: 0 });
  }, [key]);

  const onScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || !track.clientWidth) return;
    const index = Math.round(track.scrollLeft / track.clientWidth);
    setCurrent(Math.max(0, Math.min(count - 1, index)));
  }, [count]);

  const goTo = useCallback((index: number) => {
    const track = trackRef.current;
    if (!track) return;
    const next = Math.max(0, Math.min(count - 1, index));
    let reduce = false;
    try { reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { reduce = false; }
    track.scrollTo({ left: next * track.clientWidth, behavior: reduce ? "auto" : "smooth" });
    setCurrent(next);
  }, [count]);

  const onKeyDown = useCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight") { event.preventDefault(); goTo(current + 1); }
    else if (event.key === "ArrowLeft") { event.preventDefault(); goTo(current - 1); }
    else if (event.key === "Home") { event.preventDefault(); goTo(0); }
    else if (event.key === "End") { event.preventDefault(); goTo(count - 1); }
  }, [count, current, goTo]);

  if (count <= 1) {
    const image = images[0];
    return (
      <div className="sp-image">
        {image ? <Photo image={image} eager /> : <RacketPlaceholder size={140} />}
        {badge}
      </div>
    );
  }

  return (
    <section
      className="sp-gallery"
      aria-roledescription="carousel"
      aria-label={`Photos of ${name}`}
      onKeyDown={onKeyDown}
    >
      <div className="sp-gallery__frame">
        <div
          ref={trackRef}
          className="sp-gallery__track"
          tabIndex={0}
          role="group"
          aria-label={`Image ${current + 1} of ${count}. Use the arrow keys to see the others.`}
          onScroll={onScroll}
        >
          {images.map((image, index) => (
            <div
              key={`${image.src}-${index}`}
              className="sp-image sp-gallery__slide"
              role="group"
              aria-roledescription="slide"
              aria-label={`Image ${index + 1} of ${count}`}
              aria-hidden={index === current ? undefined : true}
            >
              <Photo image={image} eager={index === 0} />
            </div>
          ))}
        </div>
        {badge}
        <button
          type="button"
          className="sp-gallery__arrow is-prev"
          aria-label="Previous image"
          disabled={current === 0}
          onClick={() => goTo(current - 1)}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="sp-gallery__arrow is-next"
          aria-label="Next image"
          disabled={current === count - 1}
          onClick={() => goTo(current + 1)}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="sp-gallery__dots">
        {images.map((image, index) => (
          <button
            key={`${image.src}-${index}`}
            type="button"
            className={`sp-gallery__dot${index === current ? " is-on" : ""}`}
            aria-label={`Show image ${index + 1} of ${count}`}
            aria-current={index === current ? "true" : undefined}
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </section>
  );
}

function Photo({ image, eager }: { image: ShopImageView; eager: boolean }) {
  return (
    <img
      src={image.src}
      srcSet={image.srcSet}
      sizes={image.sizes}
      width={image.width}
      height={image.height}
      alt={image.alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}
