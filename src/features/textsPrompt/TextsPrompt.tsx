// The one-time "Keep getting texts?" card (Paul, 2026-12-04). Shown on Home to a signed-in player
// with a phone who has never answered; either answer is saved with the exact wording shown and the
// card never comes back. Unticked/optional by design: "No thanks" is a full answer.
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageSquareText } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { getStoredAuthToken } from "../../services/authToken";
import { SMS_CONSENT_FINE_PRINT, SMS_CONSENT_LABEL } from "../../services/smsConsent";
import { fetchSmsConsentStatus, saveSmsConsentAnswer, type SmsConsentStatus } from "../../api/smsSettings";
import { shouldShowTextsPrompt } from "./textsPromptModel";
import "./TextsPrompt.css";

export default function TextsPrompt() {
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth() as { isAuthenticated?: boolean };
  const [status, setStatus] = useState<SmsConsentStatus | null>(null);
  const [answered, setAnswered] = useState(false);
  const [saving, setSaving] = useState<boolean | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || answered) return undefined;
    const token = getStoredAuthToken();
    if (!token) return undefined;
    const controller = new AbortController();
    fetchSmsConsentStatus(token, controller.signal)
      .then(setStatus)
      .catch(() => setStatus(null));
    return () => controller.abort();
  }, [isAuthenticated, answered]);

  if (!shouldShowTextsPrompt({ pathname, signedIn: Boolean(isAuthenticated), status, answeredThisSession: answered })) {
    return null;
  }

  const answer = async (granted: boolean) => {
    const token = getStoredAuthToken();
    if (!token) return;
    setSaving(granted);
    setError(false);
    try {
      await saveSmsConsentAnswer(token, granted);
      setAnswered(true);
    } catch {
      setError(true);
    } finally {
      setSaving(null);
    }
  };

  return (
    <aside className="texts-prompt" role="dialog" aria-labelledby="texts-prompt-title">
      <div className="texts-prompt__icon" aria-hidden="true">
        <MessageSquareText size={18} />
      </div>
      <div className="texts-prompt__body">
        <h2 id="texts-prompt-title" className="texts-prompt__title">Keep getting texts?</h2>
        <p className="texts-prompt__text">{SMS_CONSENT_LABEL}</p>
        <p className="texts-prompt__fine">{SMS_CONSENT_FINE_PRINT}</p>
        {error ? <p className="texts-prompt__error">That didn&apos;t save. Try again.</p> : null}
        <div className="texts-prompt__actions">
          <button type="button" className="texts-prompt__yes" disabled={saving !== null} onClick={() => answer(true)}>
            {saving === true ? "Saving…" : "Yes, text me"}
          </button>
          <button type="button" className="texts-prompt__no" disabled={saving !== null} onClick={() => answer(false)}>
            {saving === false ? "Saving…" : "No thanks"}
          </button>
        </div>
      </div>
    </aside>
  );
}
