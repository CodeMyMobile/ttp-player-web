// Texts: the player's answer to "Keep getting texts?" (one-time prompt, pay-link checkbox) and
// their "Text messages" on/off setting. See ttp-api #542 / #544.
import { request } from "./http";
import { SMS_DISCLOSURE_TEXT, SMS_DISCLOSURE_VERSION } from "../services/smsConsent";

export type SmsConsentStatus = {
  has_phone: boolean;
  decision: "granted" | "declined" | null;
  needs_prompt: boolean;
  texts_enabled: boolean;
};

export const fetchSmsConsentStatus = (token: string, signal?: AbortSignal) =>
  request<SmsConsentStatus>("/player/sms-consent", { token, authScheme: "Token", signal });

/** Yes or no to texts, saved with the exact wording the player saw. */
export const saveSmsConsentAnswer = (token: string, granted: boolean) =>
  request<{ decision: string; needs_prompt: boolean }>("/player/sms-consent", {
    method: "POST",
    token,
    authScheme: "Token",
    body: { granted, disclosureVersion: SMS_DISCLOSURE_VERSION, disclosureText: SMS_DISCLOSURE_TEXT },
  });

/** "Text messages" on or off: off stops every text except a password reset. */
export const setTextsEnabled = (token: string, enabled: boolean) =>
  request<{ texts_enabled?: boolean }>("/player/personal_details", {
    method: "PATCH",
    token,
    authScheme: "Token",
    body: { texts_enabled: enabled },
  });

/** The pay page's optional checkbox, recorded apart from checkout (no sign-in: the link is the key). */
export const savePayLinkSmsConsent = (payToken: string, granted: boolean) =>
  request<{ recorded: boolean }>(`/restringing/pay-links/${encodeURIComponent(payToken)}/sms-consent`, {
    method: "POST",
    body: { granted },
  });
