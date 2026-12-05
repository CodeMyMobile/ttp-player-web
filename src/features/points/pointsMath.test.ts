import test from "node:test";
import assert from "node:assert/strict";

import {
  earnedToast,
  expiryLine,
  formatDollars,
  howToEarn,
  isZeroBalance,
  organiserStrip,
  showIntroBanner,
  pointsToCents,
  rewardProgress,
} from "./pointsMath";
import { hostedMatchInfo } from "./hostedMatch";

const wallet = {
  points: 240,
  points_value_cents: 1200,
  redeem_block_points: 100,
  redeem_block_cents: 500,
  redeemable_points: 200,
  redeemable_cents: 1000,
  points_to_next_reward: 60,
  next_expiry: null,
  entries: [],
};

test("balance to dollars: the wallet's own value, else 5¢ a point", () => {
  assert.equal(pointsToCents(240, wallet), 1200);
  assert.equal(formatDollars(pointsToCents(240, wallet)), "$12");
  assert.equal(pointsToCents(240, null), 1200);
  // A shop whose points are worth 2¢.
  assert.equal(pointsToCents(150, { points: 150, points_value_cents: 300 }), 300);
  assert.equal(formatDollars(845), "$8.45");
});

test("progress to the next $5 off", () => {
  assert.deepEqual(rewardProgress(wallet), { points: 240, readyCents: 1000, toNext: 60, blockCents: 500, percent: 40 });
  assert.deepEqual(
    rewardProgress({ points: 75, redeemable_cents: 0, points_to_next_reward: 25, redeem_block_points: 100, redeem_block_cents: 500 }),
    { points: 75, readyCents: 0, toNext: 25, blockCents: 500, percent: 75 },
  );
  // From config when the API sends only the balance.
  assert.deepEqual(rewardProgress({ points: 30 }), { points: 30, readyCents: 0, toNext: 70, blockCents: 500, percent: 30 });
  assert.equal(rewardProgress({ points: 0 }).percent, 0);
});

test("the zero-balance state: no points, or no wallet at the Garage", () => {
  assert.equal(isZeroBalance(null), true);
  assert.equal(isZeroBalance({ points: 0, credit_cents: 500 }), true);
  assert.equal(isZeroBalance(wallet), false);
});

test("expiry line only within 30 days", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const soon = { ...wallet, next_expiry: { expires_at: "2026-12-20T12:00:00Z", points: 50 } };
  assert.match(expiryLine(soon, now, 30, "en-US") || "", /^50 points expire Dec 20$/);
  const later = { ...wallet, next_expiry: { expires_at: "2027-02-20T12:00:00Z", points: 50 } };
  assert.equal(expiryLine(later, now, 30, "en-US"), null);
  assert.equal(expiryLine(wallet, now), null);
});

test("the earned toast names the reason, and never shows for spending or expiry", () => {
  const earned = (reason: string, amount: number, points: number) =>
    ({ points, entries: [{ id: 1, kind: "points" as const, amount, reason }] });
  assert.equal(earnedToast(215, earned("match_organised", 25, 240)), "+25 points for organising a match");
  assert.equal(earnedToast(235, earned("match_played", 5, 240)), "+5 points for playing a match");
  assert.equal(earnedToast(192, earned("order_earned", 48, 240)), "+48 points from your Garage order");
  assert.equal(earnedToast(340, earned("order_redeemed", -100, 240)), null);
  assert.equal(earnedToast(290, earned("expired", -50, 240)), null);
  // Nothing seen yet: no toast the first time.
  assert.equal(earnedToast(null, earned("match_organised", 25, 240)), null);
  // Unknown reason: just the amount.
  assert.equal(earnedToast(230, earned("something_new", 10, 240)), "+10 points");
});

test("the organiser strip: on, hosting and under the cap, with the API's numbers", () => {
  const summary = { enabled: true, host_points: 25, monthly_cap: 8, organised_this_month: 3 };
  assert.equal(
    organiserStrip(summary, { hosting: true, singles: true }),
    "You're organising: earn 25 points once it's played with at least 1 other player",
  );
  assert.equal(
    organiserStrip(summary, { hosting: true, singles: false }),
    "You're organising: earn 25 points once it's played with at least 3 other players",
  );
  assert.equal(organiserStrip(summary, { hosting: false, singles: true }), null);
  assert.equal(organiserStrip({ ...summary, organised_this_month: 8 }, { hosting: true, singles: true }), null);
  assert.equal(organiserStrip({ enabled: false }, { hosting: true, singles: true }), null);
});

test("how to earn includes the monthly cap", () => {
  const ways = howToEarn({ enabled: true, host_points: 25, player_points: 5, monthly_cap: 8 });
  assert.deepEqual(ways.map((way) => way.detail), [
    "+25 points once it's played, for up to 8 matches a month",
    "+5 points each, for up to 8 matches a month",
    "1 point for every $1 you spend",
  ]);
  assert.deepEqual(howToEarn({ enabled: false }).map((way) => way.key), ["shop"]);
});

test("the viewer's own match on Up next: hosting, singles and open spots", () => {
  const item = (match: Record<string, unknown>) => ({ source: "match", raw: match });
  const doubles = { host_id: 10, player_limit: 4, match_format: "Doubles", participants: [
    { player_id: 10, status: "hosting" }, { player_id: 11, status: "confirmed" }, { player_id: 12, status: "left" },
  ] };
  assert.deepEqual(hostedMatchInfo(item(doubles), 10), { hosting: true, singles: false, openSpots: 2 });
  assert.equal(hostedMatchInfo(item(doubles), 11), null);
  assert.deepEqual(
    hostedMatchInfo(item({ host_id: 10, player_limit: 2, match_format: "Singles", participants: [{ player_id: 10, status: "hosting" }, { player_id: 11, status: "confirmed" }] }), 10),
    { hosting: true, singles: true, openSpots: 0 },
  );
  // A lesson or an invite isn't a match the viewer organises.
  assert.equal(hostedMatchInfo({ source: "lesson", raw: doubles }, 10), null);
  assert.equal(hostedMatchInfo(item(doubles), null), null);
});

test("the intro banner: until dismissed or until points are earned by playing or shopping", () => {
  const entry = (reason: string, amount: number) => ({ id: 1, kind: "points" as const, amount, reason });
  assert.equal(showIntroBanner({ dismissed: false, wallet: { points: 0, entries: [] } }), true);
  // Welcome points don't count as earning.
  assert.equal(showIntroBanner({ dismissed: false, wallet: { points: 100, entries: [entry("welcome", 100)] } }), true);
  assert.equal(showIntroBanner({ dismissed: false, wallet: { points: 125, entries: [entry("match_organised", 25)] } }), false);
  assert.equal(showIntroBanner({ dismissed: false, wallet: { points: 48, entries: [entry("order_earned", 48)] } }), false);
  assert.equal(showIntroBanner({ dismissed: true, wallet: { points: 0, entries: [] } }), false);
});

import { matchPointsRules } from "./pointsMath";

test("match points rules: only while a shop funds them, with the server's cap", () => {
  assert.deepEqual(matchPointsRules({ enabled: false }), []);
  const rules = matchPointsRules({ enabled: true, monthly_cap: 8 });
  assert.equal(rules.length, 7);
  assert.equal(rules[1], "Singles needs at least 1 other player; doubles and group matches need at least 3.");
  assert.equal(rules[5], "Up to 8 matches a month earn points for hosting, and up to 8 for playing.");
});

import { leagueArrangeLine } from "./pointsMath";

test("league match points: the Arrange line, How to earn and the rules, only while they're on", () => {
  const on = {
    enabled: true, league_enabled: true, vendor: { id: 1, name: "The Tennis Garage" },
    host_points: 25, player_points: 5, monthly_cap: 8, organised_this_month: 2,
  };
  assert.equal(
    leagueArrangeLine(on, "Alex"),
    "Arrange it here and earn 25 points at The Tennis Garage once the result is in. Alex earns 5 for picking a time.",
  );
  // Off, or this month's organising points all earned: nothing to promise.
  assert.equal(leagueArrangeLine({ ...on, league_enabled: false }, "Alex"), null);
  assert.equal(leagueArrangeLine({ ...on, enabled: false }, "Alex"), null);
  assert.equal(leagueArrangeLine({ ...on, organised_this_month: 8 }, "Alex"), null);

  assert.deepEqual(howToEarn(on).map((way) => way.key), ["organise", "play", "league", "shop"]);
  assert.equal(howToEarn(on)[2].detail, "+25 points when you arrange it in the app and the result is in");
  assert.deepEqual(howToEarn({ ...on, league_enabled: false }).map((way) => way.key), ["organise", "play", "shop"]);

  assert.match(matchPointsRules(on)[4], /^League matches count when they're arranged in the app/);
  assert.equal(matchPointsRules({ ...on, league_enabled: false })[4], "League matches don't earn match points.");
});

import { leagueSchedulePointsLine } from "./pointsMath";

test("the league page's points line follows the Arrange line's conditions", () => {
  const on = { enabled: true, league_enabled: true, vendor: { id: 1, name: "The Tennis Garage" }, host_points: 25, monthly_cap: 8, organised_this_month: 0 };
  assert.equal(
    leagueSchedulePointsLine(on),
    "Arrange your matches here and earn 25 points each at The Tennis Garage once the result is in.",
  );
  assert.equal(leagueSchedulePointsLine({ ...on, league_enabled: false }), null);
  assert.equal(leagueSchedulePointsLine({ ...on, organised_this_month: 8 }), null);
  assert.equal(leagueSchedulePointsLine(null), null);
});
