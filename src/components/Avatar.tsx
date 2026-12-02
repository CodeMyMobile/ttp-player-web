import { useEffect, useState, type CSSProperties } from "react";

import { avatarInitials, avatarTint } from "../utils/avatarTint";
import { handleImageTransformError, photoSource, sizedImageUrl } from "../utils/playerImage";

/**
 * A person's round photo, or their initials on a tint (picked from their id, else name) when
 * there's no photo or it fails to load: never the browser's broken-image "?". The app's one
 * avatar: use it for every player and coach face.
 *
 * `decorative`: the name is said elsewhere (a row's text, a group's label), so the avatar is
 * hidden from screen readers.
 */
export function Avatar({
  name,
  src,
  id,
  size = 40,
  className = "",
  style,
  decorative = false,
  alt,
}: {
  name: string | null | undefined;
  src: string | null | undefined;
  /** For the tint: the person's user or player id. */
  id?: string | number | null;
  /** Rendered size in CSS pixels. */
  size?: number;
  className?: string;
  style?: CSSProperties;
  decorative?: boolean;
  /** Overrides the name as the accessible label. */
  alt?: string;
}) {
  const source = photoSource(src);
  const [failed, setFailed] = useState(false);
  // A new photo gets a fresh try.
  useEffect(() => setFailed(false), [source]);

  const label = alt ?? (name ? String(name) : "Player");
  const box: CSSProperties = { width: size, height: size, borderRadius: "50%", flex: "none", ...style };
  const a11y = decorative ? { "aria-hidden": true as const } : { role: "img", "aria-label": label };

  if (!source || failed) {
    const tint = avatarTint(id, name);
    return (
      <span
        className={`ttp-avatar ttp-avatar--initials ${className}`.trim()}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: tint.background,
          color: tint.color,
          fontSize: Math.max(9, Math.round(size * 0.38)),
          fontWeight: 700,
          lineHeight: 1,
          letterSpacing: "0.01em",
          userSelect: "none",
          ...box,
        }}
        {...a11y}
      >
        {avatarInitials(name)}
      </span>
    );
  }

  return (
    <img
      className={`ttp-avatar ${className}`.trim()}
      src={sizedImageUrl(source, { size })}
      width={size}
      height={size}
      alt={decorative ? "" : label}
      aria-hidden={decorative || undefined}
      loading="lazy"
      decoding="async"
      style={{ objectFit: "cover", display: "block", ...box }}
      onError={(event) => {
        // A resize that fails gets the original once; anything else is initials.
        if (event.currentTarget.dataset.imgFallback !== "done") {
          handleImageTransformError(event, source);
          if (event.currentTarget.dataset.imgFallback === "done") return;
        }
        setFailed(true);
      }}
    />
  );
}

export default Avatar;
