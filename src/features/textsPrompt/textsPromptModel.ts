// When the one-time "Keep getting texts?" card shows: on Home, for a signed-in player with a phone
// who has never answered (the API's needs_prompt). Once they answer, yes or no, it never comes back.
import type { SmsConsentStatus } from "../../api/smsSettings";

export const TEXTS_PROMPT_PATHS = new Set(["/", "/home"]);

export const shouldShowTextsPrompt = ({
  pathname,
  signedIn,
  status,
  answeredThisSession,
}: {
  pathname: string;
  signedIn: boolean;
  status: SmsConsentStatus | null;
  answeredThisSession: boolean;
}) =>
  signedIn && !answeredThisSession && TEXTS_PROMPT_PATHS.has(pathname) && Boolean(status?.needs_prompt);
