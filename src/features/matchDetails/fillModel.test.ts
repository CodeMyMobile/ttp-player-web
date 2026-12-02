import assert from "node:assert/strict";
import test from "node:test";

import { CONTACT_STATUS_LABELS, contactStatuses, declinedSummary, phoneFromQuery, shortReasons, waitingSummary } from "./fillModel";

test("suggestion reasons, short: matches together, the court, level", () => {
  assert.equal(shortReasons(["Played together 10 times", "Plays at Penmar", "Level 4.5"]), "10 matches together · Penmar");
  assert.equal(shortReasons(["Played together once", "Level 4.5"]), "1 match together · 4.5");
  assert.equal(shortReasons(["Plays at this court", "Lives nearby"]), "Plays here · Nearby");
  assert.equal(shortReasons([]), null);
  assert.equal(shortReasons(undefined), null);
});

test("a phone number in the search becomes an invite by text; names don't", () => {
  assert.equal(phoneFromQuery("(310) 555-1234"), "+13105551234");
  assert.equal(phoneFromQuery("+44 7700 900123"), "+447700900123");
  assert.equal(phoneFromQuery("310 555"), null);
  assert.equal(phoneFromQuery("Federico"), null);
});

test("contacted players: once each, joined beats declined beats no reply, never a raw status", () => {
  const contacts = contactStatuses(
    [
      { playerId: 1, name: "Federico Diaz" },
      { playerId: 2, name: "Sebastian Wu" },
      { playerId: 3, name: "Grant Lee" },
      { playerId: 4, name: "Hana Ito" },
    ],
    [
      { playerId: 2, name: "Sebastian Wu", inviteStatus: "declined" },
      { playerId: 5, name: "Ivy Park", inviteStatus: "pending" },
      { playerId: 6, name: "Jon Bell", inviteStatus: "sms_sent" },
      { playerId: 7, name: "Kim Roe", inviteStatus: "pending" },
      { playerId: 8, name: "Lu Chen", inviteStatus: "pending" },
    ],
    [4],
  );
  const by = Object.fromEntries(contacts.map((contact) => [contact.name, CONTACT_STATUS_LABELS[contact.status]]));
  assert.equal(by["Federico Diaz"], "Texted · no reply yet");
  assert.equal(by["Sebastian Wu"], "Declined");
  assert.equal(by["Hana Ito"], "Joined");
  assert.equal(by["Jon Bell"], "Texted · no reply yet");
  assert.equal(contacts.length, 8);
  assert.equal(waitingSummary(contacts), "Federico, Grant, Ivy +3");
  assert.equal(waitingSummary(contacts.filter((contact) => contact.status !== "waiting")), null);
  assert.equal(declinedSummary(contacts), "Sebastian");
  assert.equal(declinedSummary(contacts.filter((contact) => contact.status !== "declined")), null);
});
