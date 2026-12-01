// "Latest" under home v3's "Your league": proposals to answer first ("Adam wants to play you
// this week"), then recent results ("Carmen beat Danny 6–3, 6–4 · moves to 2nd"), three
// lines at most across the player's leagues. From GET /leagues/:id/latest. Pure, so it's tested.
import type { LeagueLatestRequest, LeagueLatestResult } from "../../api/leagues";
import { ordinal } from "./leagueModel";

export interface LatestLine {
  key: string;
  /** The person, in bold: "Carmen", "You". */
  lead: string;
  /** The rest: "beat Danny 6–3, 6–4 · moves to 2nd". */
  rest: string;
  href: string;
}

export interface LeagueLatest {
  leagueId: string;
  results: LeagueLatestResult[];
  requests: LeagueLatestRequest[];
}

const MAX_LINES = 3;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const firstName = (name: string | null | undefined) => String(name ?? "").trim().split(/\s+/)[0] || "Someone";

/** "6-3, 6-4" with proper dashes: "6–3, 6–4". */
const prettyScore = (score: string | null) => (score ? score.replace(/(\d)\s*-\s*(\d)/g, "$1–$2") : null);

/** "this week" when every proposed time is within a week, else the first one's date. */
const whenLine = (times: string[], now: Date): string | null => {
  const starts = times.map((time) => Date.parse(time)).filter((time) => Number.isFinite(time)).sort((a, b) => a - b);
  if (!starts.length) return null;
  if (starts[starts.length - 1] - now.getTime() <= WEEK_MS) return "this week";
  return `on ${new Date(starts[0]).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
};

export const latestLines = (leagues: LeagueLatest[], viewerId: number | null, now: Date = new Date()): LatestLine[] => {
  const isViewer = (id: number | null | undefined) => viewerId !== null && Number(id) === viewerId;
  const requests = leagues.flatMap((league) =>
    league.requests.map((request): LatestLine => {
      const when = whenLine(request.proposed_times, now);
      return {
        key: `request-${request.match_id}`,
        lead: firstName(request.from_name),
        rest: `wants to play you${when ? ` ${when}` : ""}`,
        href: `/leagues/${league.leagueId}/dashboard`,
      };
    }),
  );
  const results = leagues
    .flatMap((league) => league.results.map((result) => ({ league, result })))
    .sort((a, b) => Date.parse(b.result.confirmed_at) - Date.parse(a.result.confirmed_at))
    .map(({ league, result }): LatestLine => {
      const moved =
        result.rank_after !== null && result.rank_before !== null && result.rank_after < result.rank_before
          ? `${isViewer(result.winner_id) ? "you move" : "moves"} to ${ordinal(result.rank_after)}`
          : null;
      const loser = isViewer(result.loser_id) ? "you" : firstName(result.loser_name);
      return {
        key: `result-${result.fixture_id}`,
        lead: isViewer(result.winner_id) ? "You" : firstName(result.winner_name),
        rest: [`beat ${loser}${prettyScore(result.score) ? ` ${prettyScore(result.score)}` : ""}`, moved].filter(Boolean).join(" · "),
        href: `/leagues/${league.leagueId}/dashboard?section=standings`,
      };
    });
  return [...requests, ...results].slice(0, MAX_LINES);
};
