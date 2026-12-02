import { useEffect, useRef } from "react";

import "./MatchDetails.css";

/**
 * A small confirmation: a title, a line, a destructive action and Keep. Esc or the backdrop
 * keeps; focus starts on Keep, so a stray Enter doesn't destroy anything.
 */
export function ConfirmSheet({
  title,
  body,
  confirmLabel,
  busyLabel,
  busy = false,
  keepLabel = "Keep match",
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  keepLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const keepRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    keepRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return (
    <div className="md-confirm" role="presentation" onClick={() => !busy && onClose()}>
      <div
        className="md-confirm__sheet"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="md-confirm-title"
        aria-describedby="md-confirm-body"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="md-confirm-title" className="md-confirm__title">
          {title}
        </h2>
        <p id="md-confirm-body" className="md-confirm__body">
          {body}
        </p>
        <div className="md-confirm__actions">
          <button type="button" className="md-confirm__danger" onClick={onConfirm} disabled={busy}>
            {busy ? busyLabel ?? confirmLabel : confirmLabel}
          </button>
          <button ref={keepRef} type="button" className="md-confirm__keep" onClick={onClose} disabled={busy}>
            {keepLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
