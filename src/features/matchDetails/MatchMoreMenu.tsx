import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

import "./MatchDetails.css";

/** The host's "•••": Edit match, and Cancel match (which asks first). */
export function MatchMoreMenu({ onEdit, onCancel, className = "" }: { onEdit: () => void; onCancel: () => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div ref={wrapRef} className={`md-more ${className}`.trim()}>
      <button
        type="button"
        className="md-icon-btn"
        aria-label="More: edit or cancel match"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreHorizontal size={22} aria-hidden="true" />
      </button>
      {open ? (
        <div role="menu" className="md-more__menu">
          <button type="button" role="menuitem" className="md-more__item" onClick={choose(onEdit)}>
            Edit match
          </button>
          <button type="button" role="menuitem" className="md-more__item md-more__item--danger" onClick={choose(onCancel)}>
            Cancel match
          </button>
        </div>
      ) : null}
    </div>
  );
}
