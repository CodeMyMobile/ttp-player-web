// Feature flags for the player web app.
//
// VITE_HOME_V2 gates the redesigned home page. Default OFF: when unset/false the
// existing DashboardPage renders unchanged, so the "flag off = identical to
// today" guarantee is structural rather than a matter of care.
const truthy = (value: unknown) =>
  value === true ||
  value === "1" ||
  value === "true" ||
  value === "on" ||
  value === "yes";

// A flag can also be switched on for one browser, to try it on production: localStorage
// "<key>" === "1". Opening the app with ?<param>=1 sets it and ?<param>=0 clears it; the
// param can sit before the # or inside the hash route (#/?myweek=1).
const FLAG_OVERRIDES = {
  myweek: "ttp_flag_my_week",
  homev2: "ttp_flag_home_v2",
  restringv2: "ttp_flag_restring_v2",
  homepoints: "ttp_flag_home_points",
  shopbooking: "ttp_flag_shop_booking",
  homev3: "ttp_flag_home_v3",
  shoprackets: "ttp_flag_shop_rackets",
  tips: "ttp_flag_tips",
  createv2: "ttp_flag_create_v2",
  shop: "ttp_flag_shop_v1",
  lessonsv2: "ttp_flag_lessons_v2",
} as const;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const browserStorage = (): StorageLike | null => {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
};

const isOverridden = (key: string, storage: StorageLike | null = browserStorage()) => {
  try {
    return storage?.getItem(key) === "1";
  } catch {
    return false;
  }
};

/** Applies ?myweek= / ?homev2= from the address. Runs once, before the app renders. */
export const applyFlagOverridesFromUrl = (
  location: { search?: string; hash?: string } | null = typeof window !== "undefined" ? window.location : null,
  storage: StorageLike | null = browserStorage(),
) => {
  if (!location || !storage) return;
  const hash = location.hash ?? "";
  const queries = [location.search ?? "", hash.includes("?") ? hash.slice(hash.indexOf("?")) : ""];
  for (const query of queries) {
    const params = new URLSearchParams(query);
    for (const [param, key] of Object.entries(FLAG_OVERRIDES)) {
      const value = params.get(param);
      try {
        if (value === "1") storage.setItem(key, "1");
        else if (value === "0") storage.removeItem(key);
      } catch {
        // No storage: the build's setting stands.
      }
    }
  }
};

export const isHomeV2Enabled = () =>
  truthy(import.meta.env?.VITE_HOME_V2) || isOverridden(FLAG_OVERRIDES.homev2);

// VITE_HOME_V3 gates the next home page (docs/Refined.dc.html): shortcut row, Up next, your
// league, racket, circle, lessons and coaches, coming up. Default OFF; try it with ?homev3=1.
// Desktop keeps the current top bar until mobile ships.
export const isHomeV3Enabled = () =>
  truthy(import.meta.env?.VITE_HOME_V3) || isOverridden(FLAG_OVERRIDES.homev3);

// VITE_MY_WEEK gates My Week: the Play and My Week tabs in place of Leagues and Schedule,
// /play, /my-week, and /player/calendar redirecting to /my-week. Default OFF.
export const isMyWeekEnabled = () =>
  truthy(import.meta.env?.VITE_MY_WEEK) || isOverridden(FLAG_OVERRIDES.myweek);

// VITE_RESTRING_V2 gates the redesigned restring entry: Order again, the two-way choice,
// Stringers near you, the string list and the level-first quiz. Default OFF; ?restringv2=1
// turns it on for one browser.
export const isRestringV2Enabled = () =>
  truthy(import.meta.env?.VITE_RESTRING_V2) || isOverridden(FLAG_OVERRIDES.restringv2);

// VITE_HOME_POINTS gates points on the redesigned home (features/points): the header chip,
// the "Your points" card, earn hints, the earned toast, the intro banner and /points.
// Default OFF; ?homepoints=1 turns it on for one browser. Home v2 must be on too.
export const isHomePointsEnabled = () =>
  truthy(import.meta.env?.VITE_HOME_POINTS) || isOverridden(FLAG_OVERRIDES.homepoints);

// VITE_SHOP_BOOKING_V2 gates the restring booking redesign: the shop page without its inline
// booking form ("Book a restring" in the header, a slim points line) and the full-screen
// booking at /<shop>/restring. Default OFF; ?shopbooking=1 turns it on for one browser.
export const isShopBookingV2Enabled = () =>
  truthy(import.meta.env?.VITE_SHOP_BOOKING_V2) || isOverridden(FLAG_OVERRIDES.shopbooking);

// VITE_CREATE_V2: the New match bottom sheet (features/createMatch), one question per step over
// the current page. Every way to make a match opens it. Default ON (W7); VITE_CREATE_V2=false
// (a rebuild) brings back the old full-page flow at /create, kept for one release as the
// rollback.
const falsy = (value: unknown) => value === false || value === "0" || value === "false" || value === "off" || value === "no";
export const isCreateV2Enabled = () => !falsy(import.meta.env?.VITE_CREATE_V2);

// VITE_TIPS gates our own tip videos (ttp-api /tips, uploaded in the admin) on home v3 (a
// row of thumbnails) and in My Week (they replace YouTube's tip of the day once any are
// published). The /tips pages work either way. Default OFF; ?tips=1 turns it on for one browser.
export const isTipsEnabled = () => truthy(import.meta.env?.VITE_TIPS) || isOverridden(FLAG_OVERRIDES.tips);

// VITE_SHOP_RACKETS gates rackets on the shop's page: a Rackets section after the top card
// (with reviews, hours, address and about as short rows below it), a racket page at
// /<shop>/rackets/<model>, and buying one in the app. Needs VITE_SHOP_BOOKING_V2 (the page
// layout it goes in). Default OFF; ?shoprackets=1 turns it on for one browser.
export const isShopRacketsEnabled = () =>
  truthy(import.meta.env?.VITE_SHOP_RACKETS) || isOverridden(FLAG_OVERRIDES.shoprackets);

// VITE_SHOP_V1 gates the Tennis Plan shop: /shop (rackets and restringing from The Tennis
// Garage), /shop/p/<racket>, /shop/orders and /shop/orders/<id>, and home's Shop shortcut
// pointing at /shop instead of the shop's own page. With it off those paths aren't routes at
// all. Default OFF; ?shop=1 turns it on for one browser.
export const isShopV1Enabled = () => truthy(import.meta.env?.VITE_SHOP_V1) || isOverridden(FLAG_OVERRIDES.shop);

// VITE_VENDOR_PAGE gates the redesigned public vendor page at /:vendorSlug. Default OFF: when
// unset/false the existing RestringingPlayerFlow renders for vendor links unchanged.
export const isVendorPageEnabled = () => truthy(import.meta.env?.VITE_VENDOR_PAGE);

// VITE_LEAGUE_COACHING_PROMPTS gates the league dashboard's lesson prompts: the "Group
// lessons at your level" card, the ladder nudge and the unranked hero's clinic link.
// Default OFF.
export const isLeagueCoachingPromptsEnabled = () => truthy(import.meta.env?.VITE_LEAGUE_COACHING_PROMPTS);

// VITE_HOME_FIND_PLAYERS gates the home page's "Players to hit with" carousel and the
// compact "Find players" tile. Default OFF.
export const isHomeFindPlayersEnabled = () => truthy(import.meta.env?.VITE_HOME_FIND_PLAYERS);

// VITE_LESSONS_V2 gates the group lessons redesign: /lessons (from Home) and Play's Lessons tab
// as one list of classes with day, coach and level filters, Play as Matches · Leagues · Lessons,
// and the class page, booking sheet and sharing that follow. Default OFF; try it with
// ?lessonsv2=1.
export const isLessonsV2Enabled = () =>
  truthy(import.meta.env?.VITE_LESSONS_V2) || isOverridden(FLAG_OVERRIDES.lessonsv2);
