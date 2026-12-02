import { request } from "./http";
import {
  normalizePlayedWithResponse,
  type PlayedWithResponse,
} from "../utils/playedWith";

export const getPlayedWith = async (
  playerId: string | number,
  { signal, token }: { signal?: AbortSignal; token?: string | null } = {},
): Promise<PlayedWithResponse> => {
  const response = await request<unknown>(`/players/${playerId}/played-with`, {
    signal,
    token: token ?? undefined,
  });
  return normalizePlayedWithResponse(response);
};

export interface PlayerConnection {
  id: number;
  full_name: string;
  profile_picture: string | null;
  played_together: boolean;
  hit_connected: boolean;
}

/** Who the signed-in player has played a match with or hit with, most recent first (ttp-api #511). */
export const getMyConnections = async ({ signal, token }: { signal?: AbortSignal; token?: string | null } = {}): Promise<PlayerConnection[]> => {
  const response = await request<{ connections?: PlayerConnection[] }>(`/players/me/connections`, {
    signal,
    token: token ?? undefined,
  });
  return Array.isArray(response?.connections) ? response.connections : [];
};
