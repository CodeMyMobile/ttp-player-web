import React from "react";
import { Avatar } from "../../components/Avatar";

const SIZES = { xs: 24, sm: 32, md: 40, lg: 48, xl: 64 };

/**
 * The matches app's avatar, now the app's one Avatar underneath: the photo, or initials on a
 * tint when there's none or it fails to load. `variant` and `showBadge` are kept so callers
 * don't change, but no longer draw anything.
 */
// eslint-disable-next-line no-unused-vars
const PlayerAvatar = ({ name, imageUrl, fallback, alt, size = "md", className = "", variant, showBadge, id }) => (
  <Avatar
    name={fallback && String(fallback).trim() && !name ? String(fallback).trim() : name}
    src={imageUrl}
    id={id}
    size={SIZES[size] || SIZES.md}
    className={className}
    alt={alt || `${name || "Player"} avatar`}
  />
);

export default PlayerAvatar;
