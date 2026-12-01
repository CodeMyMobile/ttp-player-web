// Home v3's "Coming up": leagues still taking sign-ups (GET /leagues "available": deadline not
// passed, spots left), soonest start first, that the player isn't already in. Events and
// promos (a demo day) come later with an admin-managed list. Pure, so it's tested.
import type { League } from "../../api/leagues";

export interface ComingUpRow {
  key: string;
  /** "Winter Flex League · 4.5" */
  title: string;
  /** "Starts Jan 5 · $40 entry · 3 spots left" */
  detail: string | null;
  href: string;
}

const MAX_ROWS = 2;
const clean = (value: unknown): string => String(value ?? "").trim();

const dateOnly = (value: unknown): Date | null => {
  const text = clean(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const monthDay = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

const money = (cents: unknown): string | null => {
  const value = Number(cents);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value % 100 === 0 ? `$${value / 100}` : `$${(value / 100).toFixed(2)}`;
};

export const comingUpRows = (
  available: League[],
  mine: League[] = [],
  now: Date = new Date(),
): ComingUpRow[] => {
  const mineIds = new Set(mine.map((league) => String(league.id)));
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return (Array.isArray(available) ? available : [])
    .filter((league) => league && !mineIds.has(String(league.id)) && league.is_full !== true)
    .filter((league) => {
      const deadline = dateOnly(league.deadline);
      return !deadline || deadline >= today;
    })
    .sort((a, b) => (dateOnly(a.start_date)?.getTime() ?? Infinity) - (dateOnly(b.start_date)?.getTime() ?? Infinity))
    .slice(0, MAX_ROWS)
    .map((league) => {
      const name = clean(league.name) || "League";
      const band = clean(league.skill_band);
      const title = band && !name.includes(band) ? `${name} · ${band}` : name;
      const start = dateOnly(league.start_date);
      const deadline = dateOnly(league.deadline);
      const spots = Number(league.spots_remaining);
      const detail = [
        start ? (start > today ? `Starts ${monthDay(start)}` : deadline ? `Join by ${monthDay(deadline)}` : "Under way") : null,
        money(league.cost_cents) ? `${money(league.cost_cents)} entry` : null,
        Number.isFinite(spots) && spots > 0 && spots <= 5 ? `${spots} spot${spots === 1 ? "" : "s"} left` : null,
      ].filter(Boolean);
      return { key: `league-${league.id}`, title, detail: detail.length ? detail.join(" · ") : null, href: `/leagues/${league.id}` };
    });
};
