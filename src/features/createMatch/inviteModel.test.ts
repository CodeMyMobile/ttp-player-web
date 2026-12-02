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

import { partnerDetail, partnerRows } from "./inviteModel";

test("suggestions: played with most, then hit with", () => {
  const player = (id: number, name: string) => ({ kind: "player" as const, id, name, avatarUrl: null, ntrp: null });
  const rows = partnerRows(
    [
      { invitee: player(1, "Danny Eide"), together: 3 },
      { invitee: player(2, "Liam Ortiz"), together: 10 },
    ],
    [
      { id: 2, full_name: "Liam Ortiz", profile_picture: null, hit_connected: true },
      { id: 1, full_name: "Danny Eide", profile_picture: null, hit_connected: false },
      { id: 5, full_name: "Nina Park", profile_picture: "p.jpg", hit_connected: true },
    ],
  );
  assert.deepEqual(
    rows.map((row) => [row.invitee.name, partnerDetail(row)]),
    [
      ["Liam Ortiz", "10 matches together · Hit together"],
      ["Danny Eide", "3 matches together"],
      ["Nina Park", "Hit together"],
    ],
  );
  assert.equal(rows[2].invitee.avatarUrl, "p.jpg");
  assert.equal(partnerDetail({ ...rows[1], together: 1 }), "1 match together");
});
