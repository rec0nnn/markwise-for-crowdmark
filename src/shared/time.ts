// Date utilities. Everything takes an explicit IANA time zone so it is testable and DST-safe.

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export function localTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const partsCache = new Map<string, Intl.DateTimeFormat>();
function ymdFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    partsCache.set(timeZone, f);
  }
  return f;
}

/**
 * Calendar day number of an instant in a time zone: days since 1970-01-01 of the *local* date.
 * Two instants on the same local date get the same number, regardless of DST.
 */
export function localDayNumber(date: Date, timeZone: string): number {
  const parts = ymdFormatter(timeZone).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return Math.round(Date.UTC(get('year'), get('month') - 1, get('day')) / DAY_MS);
}

/** Whole local calendar days from `from` to `to` (0 = same day, 1 = tomorrow, -1 = yesterday). */
export function calendarDaysBetween(from: Date, to: Date, timeZone: string): number {
  return localDayNumber(to, timeZone) - localDayNumber(from, timeZone);
}

/** Parses an ISO string; returns null for anything that isn't a valid date. */
export function parseIso(value: unknown): Date | null {
  if (typeof value !== 'string' || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "in 3 h", "in 2 d", "5 min ago". Short, for list rows. */
export function formatRelative(target: Date, now: Date): string {
  const diff = target.getTime() - now.getTime();
  const abs = Math.abs(diff);
  let text: string;
  if (abs < HOUR_MS) text = `${Math.max(1, Math.round(abs / MINUTE_MS))} min`;
  else if (abs < 2 * DAY_MS) text = `${Math.round(abs / HOUR_MS)} h`;
  else text = `${Math.round(abs / DAY_MS)} d`;
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

export function formatDue(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
