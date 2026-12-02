import assert from "node:assert/strict";
import test from "node:test";

import {
  addInvitees,
  formatPhone,
  inviteProgress,
  inviteeLabel,
  looksLikePhone,
  normalizePhone,
  postLabel,
  toggleInvitee,
  waitlistLine,
  type Invitee,
} from "./inviteModel";

const fede: Invitee = { kind: "player", id: 81, name: "Federico Gagliardone", avatarUrl: null, ntrp: 4.5 };
const sam: Invitee = { kind: "phone", phone: "+13105550142", firstName: "Sam" };

test("labels, phones and picking", () => {
  assert.equal(inviteeLabel(fede), "Federico G.");
  assert.equal(inviteeLabel({ ...fede, name: "Cher" }), "Cher");
  assert.equal(inviteeLabel(sam), "Sam (text)");
  assert.equal(looksLikePhone("310 555 0142"), true);
  assert.equal(looksLikePhone("(310) 555-0142"), true);
  assert.equal(looksLikePhone("Dan"), false);
  assert.equal(looksLikePhone("310"), false);
  assert.equal(normalizePhone("310 555 0142"), "+13105550142");
  assert.equal(normalizePhone("1-310-555-0142"), "+13105550142");
  assert.equal(normalizePhone("555 0142"), "");
  assert.equal(formatPhone("+13105550142"), "(310) 555-0142");
  assert.equal(addInvitees([fede], [fede, sam]).length, 2);
  assert.deepEqual(toggleInvitee([fede, sam], fede), [sam]);
});

test("counter, waitlist wording and the post button", () => {
  assert.equal(inviteProgress(8, 3), "4 more to go");
  assert.equal(inviteProgress(8, 7), "All spots covered");
  assert.equal(inviteProgress(8, 9), "2 more than spots");
  assert.equal(waitlistLine(8), "The first 7 to say yes get in. After that, they can join the waitlist.");
  assert.equal(postLabel(9), "Post and send 9 invites");
  assert.equal(postLabel(1), "Post and send 1 invite");
  assert.equal(postLabel(0), "Post match");
});
