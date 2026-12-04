import { request } from "./http";

/** Lessons v2 (VITE_LESSONS_V2): ttp-api GET /api/lessons/classes. Public; signed in adds `viewer`. */

export interface ClassLevel {
  min: number;
  /** Null for an open-ended band ("4.0+"). */
  max: number | null;
  /** "3.5–4.5", "4.0+". */
  label: string;
}

export interface ClassWeather {
  temperature_f: number | null;
  short_forecast: string | null;
  is_daytime: boolean | null;
  wind_mph: number | null;
  rain_chance: number | null;
}

export interface LessonClass {
  id: number;
  title: string;
  format: "open" | "restricted";
  /** Venue date, "2026-12-05". */
  date: string | null;
  /** Venue wall clock, "2026-12-05T08:00:00". */
  starts_at: string | null;
  ends_at: string | null;
  duration_minutes: number | null;
  /** Null: all levels. */
  level: ClassLevel | null;
  coach: {
    id: number;
    slug: string | null;
    name: string | null;
    first_name: string | null;
    photo_url: string | null;
    certifications: string[];
  };
  venue: {
    location_id: number | null;
    name: string | null;
    address: string | null;
    lat: number | null;
    lng: number | null;
    distance_miles: number | null;
  };
  spots: {
    /** Null: no limit. */
    limit: number | null;
    left: number | null;
    full: boolean;
    waitlist_count: number;
  };
  price_cents: number | null;
  pack_from_per_class_cents: number | null;
  weather: ClassWeather | null;
  booked_by_me: boolean;
  /** Another provider's class, booked on their site (ttp-api #559): no price, spots or packs. */
  kind?: "external";
  external?: { url: string };
}

export interface LessonClassList {
  time_zone: string;
  /** Today at the venues, "2026-12-04". */
  today: string;
  from: string;
  days: number;
  /** Signed in: the player's level (NTRP), or null when they haven't one. */
  viewer: { level: number | null } | null;
  pack_reward: { max_credit_cents: number; max_points: number; shop_name: string } | null;
  classes: LessonClass[];
}

export const getLessonClasses = ({
  token,
  lat,
  lng,
  signal,
}: {
  token?: string | null;
  lat?: number | null;
  lng?: number | null;
  signal?: AbortSignal;
}) => {
  const query: Record<string, string> = { days: "14" };
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    query.lat = String(lat);
    query.lng = String(lng);
  }
  return request<LessonClassList>("/lessons/classes", { token: token || undefined, signal, query });
};

export interface ClassPagePerson {
  id: number;
  first_name: string | null;
  photo_url: string | null;
  is_you?: boolean;
}

export interface ClassPack {
  id: number;
  name: string;
  lesson_count: number;
  price_cents: number;
  per_class_cents: number;
  saves_cents: number | null;
  validity_months: number | null;
  garage_reward: { points: number; credit_cents: number; shop_name: string; expires_in_days: number } | null;
}

/** ttp-api GET /api/lessons/classes/:id. Public; a private class, or one hidden from you, is a 404. */
export interface ClassPage {
  class: LessonClass & {
    cancelled: boolean;
    is_public: boolean;
    description: string | null;
    what_to_bring: string[];
    cancellation_policy: string;
    /** Open group classes have a waitlist; level-restricted ones don't (ttp-api #557). */
    waitlist_open?: boolean;
  };
  coach_stats: { classes_this_year: number | null; players_coached: number | null };
  /** Signed out: the count only. */
  going: {
    count: number;
    players: ClassPagePerson[];
    social: { first_name: string; via: "league" | "circle"; league_name: string | null } | null;
  };
  /** Signed in: people in your circle, not going, whose level fits. */
  circle_fits: { count: number; players: ClassPagePerson[] } | null;
  packs: ClassPack[];
  /** Signed in: your place on the waitlist (1 = next), or null when you aren't on it. */
  my_waitlist_position?: number | null;
}

export const getClassPage = ({
  id,
  token,
  lat,
  lng,
  signal,
}: {
  id: string | number;
  token?: string | null;
  lat?: number | null;
  lng?: number | null;
  signal?: AbortSignal;
}) => {
  const query: Record<string, string> = {};
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    query.lat = String(lat);
    query.lng = String(lng);
  }
  return request<ClassPage>(`/lessons/classes/${encodeURIComponent(String(id))}`, { token: token || undefined, signal, query });
};

export type ShareSource = "class_page" | "confirmation" | "header";

/** Logs a share and returns its link (with its own ?ref=) and the text to send. Works signed out. */
export const shareClass = ({ id, source, token }: { id: number; source: ShareSource; token?: string | null }) =>
  request<{ url: string; text: string }>(`/lessons/classes/${id}/shares`, {
    method: "POST",
    token: token || undefined,
    body: { source },
  });

// ─── Booking (W3): paying in the app, confirmed with Stripe.js (ttp-api #551, #555, #556) ───

export interface CheckoutOptions {
  /** This class on its own: price + card fee = what the card is charged. */
  class: { amount_cents: number; price_cents: number; card_fee_cents: number; garage_reward?: ClassPack["garage_reward"] };
  packs: { id: number; lesson_count: number; amount_cents: number; price_cents: number; card_fee_cents: number }[];
  /** What the Apple Pay / Google Pay button must match. */
  payment: { payment_method_types: string[]; on_behalf_of: string };
}

export const getCheckoutOptions = ({ id, token, signal }: { id: number; token: string; signal?: AbortSignal }) =>
  request<CheckoutOptions>(`/lessons/classes/${id}/checkout/options`, { token, signal });

export interface PendingPayment {
  status: "pending" | "pending_payment";
  client_secret: string;
  amount_cents: number;
}

/** Holds a seat in the class and returns the payment to confirm; { status: "succeeded" } if already paid. */
export const startClassCheckout = ({ id, token }: { id: number; token: string }) =>
  request<PendingPayment | { status: "succeeded" }>(`/lessons/classes/${id}/checkout`, { method: "POST", token });

/** After Stripe.js reports success: the API checks with Stripe and marks the seat paid. */
export const confirmClassCheckout = ({ id, token }: { id: number; token: string }) =>
  request<{ status: string }>(`/lessons/classes/${id}/checkout/confirm`, { method: "POST", token });

/** Starts buying a pack; the same key returns the same payment. */
export const startPackCheckout = ({ packId, token, idempotencyKey }: { packId: number; token: string; idempotencyKey: string }) =>
  request<(PendingPayment & { purchase_id: number }) | { status: "succeeded"; purchase: { id: number } }>(`/lessons/packs/${packId}/checkout`, {
    method: "POST",
    token,
    body: { idempotency_key: idempotencyKey },
  });

export const confirmPackCheckout = ({ purchaseId, token }: { purchaseId: number; token: string }) =>
  request<{ status: string; purchase?: { id: number } }>(`/lessons/packs/purchases/${purchaseId}/confirm`, { method: "POST", token });

/** Credits a booking to the share or invite link the player arrived by (best effort). */
export const recordClassReferral = ({ id, token, ref }: { id: number; token: string; ref: string }) =>
  request<{ recorded: boolean }>(`/lessons/classes/${id}/referral`, { method: "POST", token, body: { ref } });

/**
 * Invites people to a class (ttp-api #554): each gets an in-app notification, and a text where
 * they allow it. Never twice per person per class; blocked people and non-players are dropped.
 */
export const inviteToClass = ({ id, token, userIds }: { id: number; token: string; userIds: number[] }) =>
  request<{ invited: number[]; already_invited: number[]; already_booked: number[] }>(`/lessons/classes/${id}/invites`, {
    method: "POST",
    token,
    body: { user_ids: userIds },
  });
