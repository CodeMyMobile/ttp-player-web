import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown } from "lucide-react";

import "./MatchDetails.css";
import { googleCalendarUrl, icsContent, matchCalendarEvent } from "./matchDetailsModel";

const downloadIcs = (content: string, filename: string) => {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * "Add to calendar": a small menu with Apple / Outlook (an .ics file made here) and Google
 * Calendar (its add-event link). Title "{format} at {venue}", the address, the match's link.
 */
export function AddToCalendarMenu({
  match,
  link,
  className = "",
  variant = "outline",
}: {
  match: Record<string, unknown>;
  /** The match's link for the event's notes. */
  link: string | null;
  className?: string;
  /** "soft": the status card's purple-outlined button (MatchDetails.css), without the chevron. */
  variant?: "outline" | "soft";
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const event = matchCalendarEvent(match, link);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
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

  if (!event) return null;
  const item =
    "flex w-full items-center px-4 py-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none";

  return (
    <div ref={wrapRef} className={`relative ${className}`.trim()}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={
          variant === "soft"
            ? "md-btn md-btn--soft"
            : "inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        }
      >
        {variant === "soft" ? (
          "Add to calendar"
        ) : (
          <>
            <Calendar className="h-4 w-4" aria-hidden /> Add to calendar
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden />
          </>
        )}
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute left-0 right-0 z-20 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(16,24,40,0.12)]"
        >
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              downloadIcs(icsContent(event), `${String(event.title).replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "match"}.ics`);
              setOpen(false);
            }}
          >
            Apple / Outlook (.ics)
          </button>
          <a
            role="menuitem"
            className={`${item} border-t border-slate-100`}
            href={googleCalendarUrl(event)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            Google Calendar
          </a>
        </div>
      ) : null}
    </div>
  );
}
