import assert from "node:assert/strict";
import test from "node:test";

import {
  SMS_DISCLOSURE_VERSION,
  buildSmsConsentPayload,
  resolveSmsConsentGranted,
  withSmsConsent,
} from "./smsConsent.js";

test("buildSmsConsentPayload returns the backend consent record shape", () => {
  const payload = buildSmsConsentPayload("signup_checkbox");

  assert.equal(payload.granted, true);
  assert.equal(payload.disclosureVersion, SMS_DISCLOSURE_VERSION);
  assert.match(payload.disclosureText, /text|SMS/i);
  assert.equal(payload.method, "signup_checkbox");
});

test("withSmsConsent only attaches consent when explicitly granted", () => {
  assert.deepEqual(withSmsConsent({ phone: "4155550101" }, false), {
    phone: "4155550101",
  });

  const payload = withSmsConsent({ phone: "4155550101" }, true, "oauth_phone_capture");
  assert.equal(payload.smsConsent.granted, true);
  assert.equal(payload.smsConsent.method, "oauth_phone_capture");
});

test("resolveSmsConsentGranted reads boolean and nested consent shapes", () => {
  assert.equal(resolveSmsConsentGranted({ smsConsentGranted: true }), true);
  assert.equal(resolveSmsConsentGranted({ sms_consent_granted: true }), true);
  assert.equal(resolveSmsConsentGranted({ smsConsent: { granted: true } }), true);
  assert.equal(resolveSmsConsentGranted({ sms_consent: { granted: true } }), true);
  assert.equal(resolveSmsConsentGranted({ smsConsent: { granted: false } }), false);
  assert.equal(resolveSmsConsentGranted({}), false);
});

test("the checkbox wording (v3) is what gets recorded", () => {
  assert.equal(SMS_DISCLOSURE_VERSION, "v3");
  const payload = buildSmsConsentPayload("signup_checkbox");
  assert.match(payload.disclosureText, /^Text me when my racket's ready and when someone invites me to play\. Reply STOP anytime\./);
  assert.match(payload.disclosureText, /Optional\./);
  assert.equal(payload.disclosureVersion, "v3");
});

// The box is optional (Paul, 2026-12-04): no form may refuse to go on without it, and every
// checkbox shows the shared wording, so a record never says something the player didn't see.
test("no form makes the texts box required or shows old wording", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const path = await import("node:path");
  const root = path.resolve(import.meta.dirname, "..");
  const files = [];
  const walk = async dir => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (/\.(jsx?|tsx?)$/.test(entry.name) && !/\.test\./.test(entry.name)) files.push(full);
    }
  };
  await walk(root);
  const offenders = [];
  for (const file of files) {
    const text = await readFile(file, "utf8");
    if (/Please agree to receive SMS|agree to continue|I agree to receive SMS messages from The Tennis Plan/.test(text)) {
      offenders.push(path.relative(root, file));
    }
  }
  assert.deepEqual(offenders, []);
});
