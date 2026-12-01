import { test } from "node:test";
import assert from "node:assert/strict";

import { circleMatchIds, hasUnseenCircleMatch, markCircleSeen, parseSeen } from "./circleDot";

test("circleMatchIds reads match ids and ignores classes and junk", () => {
  assert.deepEqual(circleMatchIds({ matches: [{ match_id: 12 }, { match_id: "13" }, null, {}], group_lessons: [{ lesson_id: 4 }] }), ["12", "13"]);
  assert.deepEqual(circleMatchIds(null), []);
  assert.deepEqual(circleMatchIds({ matches: "nope" }), []);
});

test("the dot shows for a match not seen on Play yet, and not otherwise", () => {
  assert.equal(hasUnseenCircleMatch(["12", "13"], ["12"]), true);
  assert.equal(hasUnseenCircleMatch(["12"], ["12", "9"]), false);
  assert.equal(hasUnseenCircleMatch([], []), false);
});

test("opening Play marks what's there seen, newest first, capped", () => {
  assert.deepEqual(markCircleSeen(["14", "12"], ["12", "9"]), ["14", "12", "9"]);
  const many = Array.from({ length: 80 }, (_, i) => String(i));
  assert.equal(markCircleSeen(["new"], many).length, 60);
  assert.equal(markCircleSeen(["new"], many)[0], "new");
});

test("parseSeen survives missing or broken storage", () => {
  assert.deepEqual(parseSeen(null), []);
  assert.deepEqual(parseSeen("{oops"), []);
  assert.deepEqual(parseSeen('{"a":1}'), []);
  assert.deepEqual(parseSeen("[1,\"2\"]"), ["1", "2"]);
});
