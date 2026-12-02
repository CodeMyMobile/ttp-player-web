import { useEffect, useRef, useState } from "react";

import { Avatar } from "../../components/Avatar";
import "./MatchDetails.css";

export interface MessageRecipient {
  key: string;
  name: string;
  /** E.164 or digits, for sms: links and copying. */
  number: string;
  photo: string | null;
  id: string | number | null;
}

/**
 * "Message all": links that text several numbers at once aren't reliable across iPhone and
 * Android, so this sheet offers "Copy all numbers" (to paste into a new group in Messages) and
 * a Text link per player. Only numbers the viewer is allowed to see are here.
 */
export function MessageAllSheet({ recipients, onClose }: { recipients: MessageRecipient[]; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(recipients.map((recipient) => recipient.number).join(", "));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="md-confirm" role="presentation" onClick={onClose}>
      <div
        className="md-confirm__sheet md-message"
        role="dialog"
        aria-modal="true"
        aria-labelledby="md-message-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="md-message__head">
          <h2 id="md-message-title" className="md-confirm__title">
            Message players
          </h2>
          <button ref={closeRef} type="button" className="md-message__close" onClick={onClose}>
            Done
          </button>
        </div>
        <p className="md-confirm__body">Copy everyone&apos;s number into a new group text, or text one player at a time.</p>
        <button type="button" className="md-btn md-btn--primary" onClick={() => void copyAll()}>
          {copied ? "Numbers copied" : `Copy all ${recipients.length} numbers`}
        </button>
        <ul className="md-message__list">
          {recipients.map((recipient) => (
            <li key={recipient.key} className="md-message__row">
              <Avatar name={recipient.name} src={recipient.photo} id={recipient.id} size={32} decorative />
              <span className="md-message__name">{recipient.name}</span>
              <a className="md-message__text" href={`sms:${recipient.number}`}>
                Text
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
