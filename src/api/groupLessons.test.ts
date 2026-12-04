import assert from "node:assert/strict";
import test from "node:test";

import {
  holdsGroupSpot,
  isLessonNotFullError,
  isComped,
  isPayOnCourt,
  joinGroupLessonWaitlist,
  leaveGroupLessonWaitlist,
  mapUpcomingGroupLesson,
  mapUpcomingGroupLessonsResponse,
  resolveBookingState,
} from "./groupLessons";

const mockJsonResponse = (payload: unknown = {}) =>
  ({
    ok: true,
    status: 200,
    json: async () => payload,
  }) as Response;

test("isPayOnCourt matches pay_on_court case-insensitively", () => {
  assert.equal(isPayOnCourt("pay_on_court"), true);
  assert.equal(isPayOnCourt("PAY_ON_COURT"), true);
  assert.equal(isPayOnCourt("card"), false);
  assert.equal(isPayOnCourt(null), false);
});

test("isComped matches comped case-insensitively", () => {
  assert.equal(isComped("comped"), true);
  assert.equal(isComped("COMPED"), true);
  assert.equal(isComped("card"), false);
  assert.equal(isComped(null), false);
});

test("resolveBookingState treats paid active bookings as booked", () => {
  assert.deepEqual(resolveBookingState({ status: 1, paymentStatus: 1, paymentMethod: "card" }), {
    key: "booked",
    label: "Booked",
    tone: "success",
    paymentDue: false,
  });
});

test("resolveBookingState treats cancelled status or payment as cancelled", () => {
  assert.deepEqual(resolveBookingState({ status: 2, paymentStatus: 1, paymentMethod: "card" }), {
    key: "cancelled",
    label: "Cancelled",
    tone: "danger",
    paymentDue: false,
  });
  assert.deepEqual(resolveBookingState({ status: 1, paymentStatus: 2, paymentMethod: "card" }), {
    key: "cancelled",
    label: "Cancelled",
    tone: "danger",
    paymentDue: false,
  });
});

test("resolveBookingState treats active pay on court as booked with payment due", () => {
  assert.deepEqual(resolveBookingState({ status: 1, paymentStatus: 0, paymentMethod: "pay_on_court" }), {
    key: "pay_on_court",
    label: "Booked · pay on the day",
    tone: "success",
    paymentDue: true,
  });
});

test("resolveBookingState treats active comped bookings as booked without payment due", () => {
  assert.deepEqual(resolveBookingState({ status: 1, paymentStatus: 0, paymentMethod: "comped" }), {
    key: "comped",
    label: "Booked · added by coach",
    tone: "success",
    paymentDue: false,
  });
});

test("resolveBookingState treats a non-cancelled comped API record as booked", () => {
  assert.deepEqual(resolveBookingState({ status: 0, paymentStatus: 0, paymentMethod: "comped" }), {
    key: "comped",
    label: "Booked · added by coach",
    tone: "success",
    paymentDue: false,
  });
});

test("resolveBookingState leaves active unpaid card bookings pending", () => {
  assert.deepEqual(resolveBookingState({ status: 1, paymentStatus: 0, paymentMethod: "card" }), {
    key: "pending",
    label: "Pending",
    tone: "pending",
    paymentDue: false,
  });
});

test("holdsGroupSpot counts explicit reservations but not invite-only pending rows", () => {
  assert.equal(holdsGroupSpot(1, 1, "card"), true);
  assert.equal(holdsGroupSpot(1, 0, "pay_on_court"), true);
  assert.equal(holdsGroupSpot(1, 0, "card"), true);
  assert.equal(holdsGroupSpot(0, 0, "card"), true);
  assert.equal(holdsGroupSpot(0, 0, undefined), false);
  assert.equal(holdsGroupSpot(undefined, undefined, undefined), false);
  assert.equal(holdsGroupSpot(0, 0, undefined, { stripePaymentIntentId: "pi_pending" }), true);
  assert.equal(holdsGroupSpot(0, 0, undefined, { creditStatus: "pending" }), true);
  assert.equal(holdsGroupSpot(2, 1, "pay_on_court"), false);
});

test("holdsGroupSpot counts active comped reservations but not cancelled ones", () => {
  assert.equal(holdsGroupSpot(1, 0, "comped"), true);
  assert.equal(holdsGroupSpot(2, 0, "comped"), false);
});

test("holdsGroupSpot counts a non-cancelled comped API record", () => {
  assert.equal(holdsGroupSpot(0, 0, "comped"), true);
});

test("mapUpcomingGroupLesson counts pending credit participants as reserved seats", () => {
  const lesson = mapUpcomingGroupLesson({
    id: 2558,
    coach_id: 10,
    full_name: "Coach",
    start_date_time: "2026-07-15T14:00:00Z",
    end_date_time: "2026-07-15T15:00:00Z",
    player_limit: 4,
    group_price_per_person: "25",
    metadata: {
      title: "Group lesson",
      duration: 60,
    },
    group_players: [
      {
        id: 99,
        participant_id: 99,
        player_id: 7,
        full_name: "Brianna",
        payment_status: 0,
        status: 0,
        credit_status: "pending",
        credit_purchase_id: 123,
      },
    ],
  });

  assert.equal(lesson.participants.length, 1);
  assert.equal(lesson.availableSpots, 3);
  assert.equal(lesson.groupPlayers?.[0]?.creditStatus, "pending");
  assert.equal(lesson.groupPlayers?.[0]?.creditPurchaseId, 123);
});

test("mapUpcomingGroupLesson counts pay-on-court participants as active", () => {
  const lesson = mapUpcomingGroupLesson({
    id: 2559,
    coach_id: 10,
    full_name: "Coach",
    start_date_time: "2026-07-15T14:00:00Z",
    end_date_time: "2026-07-15T15:00:00Z",
    player_limit: 4,
    group_price_per_person: "25",
    metadata: {
      title: "Group lesson",
      duration: 60,
    },
    group_players: [
      {
        id: 100,
        participant_id: 100,
        player_id: 8,
        full_name: "Alex",
        payment_status: 0,
        status: 1,
        payment_method: "pay_on_court",
      },
    ],
  });

  assert.equal(lesson.participants.length, 1);
  assert.equal(lesson.availableSpots, 3);
  assert.equal(lesson.groupPlayers?.[0]?.paymentMethod, "pay_on_court");
});

test("mapUpcomingGroupLesson: a class with no player limit is open, not full", () => {
  for (const player_limit of [null, 0, undefined]) {
    const lesson = mapUpcomingGroupLesson({
      id: 3001,
      coach_id: 10,
      full_name: "Coach",
      start_date_time: "2026-07-15T14:00:00Z",
      end_date_time: "2026-07-15T15:00:00Z",
      player_limit: player_limit as unknown as number,
      open_spots: null as unknown as number,
      booked_count: 3,
      group_price_per_person: "25",
      metadata: { title: "Liveball 4.0+" },
    });
    assert.equal(lesson.spotLimit, null);
    assert.equal(lesson.availableSpots, null);
  }
});

test("mapUpcomingGroupLesson: a class at its limit is full", () => {
  const lesson = mapUpcomingGroupLesson({
    id: 3002,
    coach_id: 10,
    full_name: "Coach",
    start_date_time: "2026-07-15T14:00:00Z",
    end_date_time: "2026-07-15T15:00:00Z",
    player_limit: 4,
    open_spots: 0,
    booked_count: 4,
    group_price_per_person: "25",
    metadata: { title: "Liveball" },
  });
  assert.equal(lesson.spotLimit, 4);
  assert.equal(lesson.availableSpots, 0);
});

test("mapUpcomingGroupLessonsResponse preserves waitlist count and player position", () => {
  const response = mapUpcomingGroupLessonsResponse({
    lessons: [{ id: 77, waitlist_count: 4, waitlist_position: 2 }],
  });

  assert.deepEqual(response.lessons[0], {
    ...response.lessons[0],
    waitlistCount: 4,
    waitlistPosition: 2,
  });
});

test("preserves lesson type so restricted groups cannot offer waitlist joins", () => {
  const { lessons } = mapUpcomingGroupLessonsResponse({ lessons: [{ id: 77, lessontype_id: 3 }, { id: 78, lessontype_id: 4 }] });
  assert.deepEqual(lessons.map(lesson => lesson.lessonTypeId), [3, 4]);
});

test("mapUpcomingGroupLessonsResponse preserves an absent waitlist position", () => {
  const response = mapUpcomingGroupLessonsResponse({
    lessons: [{ id: 77, waitlist_count: 4, waitlist_position: null }],
  });

  assert.equal(response.lessons[0]?.waitlistCount, 4);
  assert.equal(response.lessons[0]?.waitlistPosition, undefined);
});

test("isLessonNotFullError recognizes the API error discriminator", () => {
  assert.equal(isLessonNotFullError({ data: { error: "lesson_not_full" } }), true);
});

test("joinGroupLessonWaitlist posts the lesson waitlist request with the token", async () => {
  const previousFetch = globalThis.fetch;
  let capturedInput: RequestInfo | URL | undefined;
  let capturedInit: RequestInit | undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedInput = input;
    capturedInit = init;
    return mockJsonResponse();
  }) as typeof fetch;

  try {
    await joinGroupLessonWaitlist({ token: "token-123", lessonId: 77 });

    assert.equal(new URL(String(capturedInput)).pathname, "/api/player/lessons/77/waitlist");
    assert.equal(capturedInit?.method, "POST");
    assert.equal((capturedInit?.headers as Record<string, string>).Authorization, "token token-123");
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("leaveGroupLessonWaitlist deletes the lesson waitlist request with the token", async () => {
  const previousFetch = globalThis.fetch;
  let capturedInput: RequestInfo | URL | undefined;
  let capturedInit: RequestInit | undefined;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedInput = input;
    capturedInit = init;
    return mockJsonResponse();
  }) as typeof fetch;

  try {
    await leaveGroupLessonWaitlist({ token: "token-123", lessonId: 77 });

    assert.equal(new URL(String(capturedInput)).pathname, "/api/player/lessons/77/waitlist");
    assert.equal(capturedInit?.method, "DELETE");
    assert.equal((capturedInit?.headers as Record<string, string>).Authorization, "token token-123");
  } finally {
    globalThis.fetch = previousFetch;
  }
});
