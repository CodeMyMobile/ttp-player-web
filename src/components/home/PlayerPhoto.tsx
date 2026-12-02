import { Avatar } from "../Avatar";
import type { DirectoryPlayer } from "../../utils/suggestedPlayer";

/**
 * A player's round photo, or their initials on a tint when there is no photo or it fails to
 * load (the app's Avatar). The one atom the carousel, the prompt's photo row and the compact
 * tile share, so the three can't drift apart.
 */
export function PlayerPhoto({
  player,
  size,
  className = "",
}: {
  player: Pick<DirectoryPlayer, "name" | "initials" | "profileImageUrl"> & { id?: string | number | null };
  size: number;
  className?: string;
}) {
  return <Avatar name={player.name} src={player.profileImageUrl} id={player.id ?? null} size={size} className={`home-photo ${className}`.trim()} />;
}
