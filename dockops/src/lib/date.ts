// Local calendar dates as YYYY-MM-DD.
// Do not use toISOString() for this: it is UTC, so in India (UTC+5:30)
// it gives yesterday's date between midnight and 05:30.
export function localISO(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "2026-12-05" → "05 Dec 2026" (local, no timezone shift). */
export function fmtLong(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
