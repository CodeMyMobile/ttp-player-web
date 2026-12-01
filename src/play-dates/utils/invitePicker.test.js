import { test } from "node:test";
import assert from "node:assert/strict";

import {
  formatPhone,
  isOverSpots,
  looksLikePhone,
  nameProblem,
  normalizePhone,
  phonePayload,
  pickableRows,
  sendErrorOf,
  sendLabel,
  sentToast,
  spotsLine,
} from "./invitePicker.js";

test("a search that's a phone number becomes a text invite; a name doesn't", () => {
  assert.equal(looksLikePhone("(310) 555-0123"), true);
  assert.equal(looksLikePhone("+1 310 555 0123"), true);
  assert.equal(looksLikePhone("310555"), false);
  assert.equal(looksLikePhone("Ana 310"), false);
  assert.equal(normalizePhone("310.555.0123"), "+13105550123");
  assert.equal(normalizePhone("1 310 555 0123"), "+13105550123");
  assert.equal(normalizePhone("+44 20 7946 0958"), "+442079460958");
  assert.equal(normalizePhone("20 7946 09581"), null);
  assert.equal(formatPhone("+13105550123"), "(310) 555-0123");
});

test("rows leave out the host, anyone in or invited, bad ids and repeats", () => {
  const rows = pickableRows(
    [{ user_id: 10 }, { user_id: 11 }, { id: 12 }, { user_id: 11 }, { user_id: null }, { user_id: 13 }],
    new Set([10, 13]),
  );
  assert.deepEqual(rows.map((row) => row.user_id ?? row.id), [11, 12]);
});

test("the spots line warns, gently, when more are picked than there are spots", () => {
  assert.equal(spotsLine(4, 0), "4 spots open");
  assert.equal(spotsLine(1, 0), "1 spot open");
  assert.equal(spotsLine(4, 6), "4 spots open · 6 selected");
  assert.equal(spotsLine(0, 2), "Match is full · 2 selected");
  assert.equal(spotsLine(null, 2), "2 selected");
  assert.equal(isOverSpots(4, 6), true);
  assert.equal(isOverSpots(4, 4), false);
  assert.equal(isOverSpots(null, 9), false);
});

test("button and toast wording", () => {
  assert.equal(sendLabel(0), "Select players to invite");
  assert.equal(sendLabel(1), "Send 1 invite");
  assert.equal(sendLabel(3), "Send 3 invites");
  assert.equal(sentToast(1), "1 invite sent");
  assert.equal(sentToast(4), "4 invites sent");
});

test("text invites need a first and last name, as the API does", () => {
  assert.match(nameProblem("", "Lee"), /first and last name/);
  assert.match(nameProblem("Jo Ann", "Lee"), /just their first name/);
  assert.equal(nameProblem("Jordan", "Lee"), null);
  assert.deepEqual(phonePayload([{ key: "x", phone: "+13105550123", firstName: "Jordan", lastName: "Lee" }]), [
    { phone: "+13105550123", firstName: "Jordan", lastName: "Lee" },
  ]);
});

test("a failed send names the numbers at fault and says nobody was invited", () => {
  const named = sendErrorOf({ response: { data: { error: "name_required_for_phone_invites", details: ["+13105550123"] } } });
  assert.deepEqual(named.phones, ["+13105550123"]);
  assert.match(named.message, /\(310\) 555-0123/);
  assert.match(named.message, /Nobody was invited yet/);
  assert.match(sendErrorOf({ data: { error: "invalid_phone_numbers", details: ["123"] } }).message, /doesn't look right/);
  assert.match(sendErrorOf(new Error("offline")).message, /didn't send/);
});
