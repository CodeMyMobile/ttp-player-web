// Single source of truth for the SMS-consent checkbox: every checkbox shows SMS_DISCLOSURE_TEXT
// and every consent record saves it with SMS_DISCLOSURE_VERSION, so the record says exactly what
// the person saw. Change the wording here, in ONE place, and bump the version.
//
// The box is OPTIONAL and UNTICKED (Paul, 2026-12-04): nobody has to agree to texts to sign up,
// book or pay. Texts about the player's own order (racket ready) don't depend on it. Wording is
// Paul's; worth a check by whoever handles A2P 10DLC registration.
//
// Keep it TRANSACTIONAL (orders, invites, reminders). Marketing texts, if ever wanted, need a
// SEPARATE optional opt-in.
export const SMS_DISCLOSURE_VERSION = "v3";

export const SMS_CONSENT_LABEL =
  "Text me when my racket's ready and when someone invites me to play. Reply STOP anytime.";

export const SMS_CONSENT_FINE_PRINT = "Optional. Msg frequency varies; msg & data rates may apply.";

export const SMS_DISCLOSURE_TEXT = `${SMS_CONSENT_LABEL} ${SMS_CONSENT_FINE_PRINT}`;

// The consent record we persist. Includes the boolean, the exact disclosure version + text
// the user saw, the capture method, and the timestamp — so the agreement is auditable.
export const buildSmsConsentPayload = (method = "signup_checkbox") => ({
  granted: true,
  disclosureVersion: SMS_DISCLOSURE_VERSION,
  disclosureText: SMS_DISCLOSURE_TEXT,
  method,
  grantedAt: new Date().toISOString(),
});

export const withSmsConsent = (payload, granted, method = "signup_checkbox") => {
  if (!granted) {
    return payload;
  }

  return {
    ...payload,
    smsConsent: buildSmsConsentPayload(method),
  };
};

export const resolveSmsConsentGranted = (record) => {
  if (!record || typeof record !== "object") return false;

  if (record.smsConsentGranted === true || record.sms_consent_granted === true) {
    return true;
  }

  const consent = record.smsConsent || record.sms_consent || record.sms_consent_record;
  return Boolean(consent && typeof consent === "object" && consent.granted === true);
};
