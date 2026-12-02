// Times with an end: "3:00–4:30 PM", "11:00 AM–12:30 PM", and lengths: "1h 30m", "1.5 hrs".
// Pure, so it's tested. `timeZone` reads the instants on a venue's clock; without it, the
// browser's clock.

const clockParts = (date: Date, timeZone?: string | null) => {
  const options: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit", hour12: true };
  if (timeZone) options.timeZone = timeZone;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", options).formatToParts(date);
  } catch {
    parts = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(date);
  }
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { clock: `${read("hour")}:${read("minute")}`, period: read("dayPeriod").toUpperCase() };
};

/** "3:00 PM". */
export const clockLabel = (date: Date, timeZone?: string | null): string => {
  const { clock, period } = clockParts(date, timeZone);
  return `${clock} ${period}`;
};

/** "3:00–4:30 PM" when both are in the afternoon, else "11:00 AM–12:30 PM". */
export const clockRangeLabel = (start: Date, end: Date, timeZone?: string | null): string => {
  const a = clockParts(start, timeZone);
  const b = clockParts(end, timeZone);
  return a.period === b.period ? `${a.clock}–${b.clock} ${b.period}` : `${a.clock} ${a.period}–${b.clock} ${b.period}`;
};

/** 90 -> "1h 30m", 120 -> "2h", 45 -> "45m". */
export const durationShort = (minutes: number): string => {
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / 60);
  const rest = whole % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
};

/** 90 -> "1.5 hrs", 60 -> "1 hr", 45 -> "45 min", 100 -> "1 hr 40 min". */
export const durationHours = (minutes: number): string => {
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  const hours = whole / 60;
  if (Number.isInteger(hours * 2)) return `${hours} ${hours === 1 ? "hr" : "hrs"}`;
  const full = Math.floor(hours);
  return `${full} ${full === 1 ? "hr" : "hrs"} ${whole % 60} min`;
};

/** Minutes, when a value is a real positive length (never a default). */
export const positiveMinutes = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number < 24 * 60 ? number : null;
};
