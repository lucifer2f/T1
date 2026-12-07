// All calendar dates are YYYY-MM-DD in Asia/Kolkata (IST), whatever the computer's timezone.
// Do not use toISOString() for this: it is UTC, so in India (UTC+5:30)
// it gives yesterday's date between midnight and 05:30.
export const TZ = 'Asia/Kolkata';
const istFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });

export function localISO(d: Date = new Date()): string {
  return istFmt.format(d); // en-CA → YYYY-MM-DD
}
export const todayIST = () => localISO();

// Pure calendar maths on YYYY-MM-DD strings (UTC midnight internally, so no DST/timezone drift).
const utc = (iso: string) => new Date(iso + 'T00:00:00Z');
const out = (d: Date) => d.toISOString().slice(0, 10);
export const isISODate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s).getTime());

export function addDays(iso: string, n: number): string {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return out(d);
}
/** 0 = Mon … 6 = Sun */
export const weekdayIndex = (iso: string) => (utc(iso).getUTCDay() + 6) % 7;
export const mondayOf = (iso: string) => addDays(iso, -weekdayIndex(iso));
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const dayShort = (iso: string) => DAY_SHORT[weekdayIndex(iso)];

/** ISO-8601 week number */
export function isoWeek(iso: string): number {
  const t = utc(iso);
  t.setUTCDate(t.getUTCDate() + 3 - weekdayIndex(iso)); // Thursday of this week
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - yearStart) / 86400000 + 1) / 7);
}

/** "2026-12-08" → "Tue 08 Dec" */
export function fmtDay(iso: string): string {
  return utc(iso).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' });
}

/** "2026-12-05" → "05 Dec 2026" (local, no timezone shift). */
export function fmtLong(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
