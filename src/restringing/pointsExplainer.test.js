import { test } from "node:test";
import assert from "node:assert/strict";

import { explainerDollars, pointsExplainerRows } from "./pointsExplainer.js";

const GARAGE = {
  points_per_dollar: 1,
  point_value_cents: 5,
  redeem_block_points: 100,
  redeem_block_cents: 500,
  points_expiry_months: 12,
  match_points: { host_points: 25, player_points: 5, monthly_cap: 8 },
};

test("the Garage's section: earn, use, matches, balance", () => {
  const rows = pointsExplainerRows(GARAGE, "The Tennis Garage");
  assert.deepEqual(rows.map((row) => row.key), ["earn", "use", "matches", "expiry"]);
  assert.equal(rows[0].detail, "1 point for every $1 you spend at The Tennis Garage.");
  assert.equal(rows[1].title, "100 points is $5 off");
  assert.match(rows[2].detail, /earn 25 points once it's played, or 5 points for playing in one, for up to 8 matches a month each\.$/);
  assert.equal(rows[3].detail, "Points last 12 months. Your balance shows on your pickup text and in the app.");
});

test("a shop without match points leaves that row out", () => {
  const { match_points: _ignored, ...plain } = GARAGE;
  assert.deepEqual(pointsExplainerRows(plain, "Other Shop").map((row) => row.key), ["earn", "use", "expiry"]);
});

test("no points, or numbers that don't add up, show nothing", () => {
  assert.equal(pointsExplainerRows(null), null);
  assert.equal(pointsExplainerRows(undefined), null);
  assert.equal(pointsExplainerRows({ ...GARAGE, redeem_block_points: 0 }), null);
  assert.equal(pointsExplainerRows({ ...GARAGE, points_per_dollar: 0 }), null);
});

test("the reward works out from the point value when the API leaves out the cents", () => {
  const { redeem_block_cents: _ignored, ...noCents } = GARAGE;
  assert.equal(pointsExplainerRows(noCents)[1].title, "100 points is $5 off");
  assert.equal(explainerDollars(1250), "$12.50");
});
