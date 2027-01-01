// Dates are local "YYYY-MM-DD" strings; never go through UTC.
const p2 = (n: number) => String(n).padStart(2, '0');

export const iso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const toDate = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a: string, b: string) => Math.round((+toDate(b) - +toDate(a)) / 864e5);
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(toDate(s)) === s;
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export const MAX_DAYS = 90;
export function tripDays(trip?: { start: string; end: string } | null): string[] {
  if (!trip?.start || !trip?.end || trip.end < trip.start) return [];
  return Array.from({ length: Math.min(daysBetween(trip.start, trip.end) + 1, MAX_DAYS) }, (_, i) => addDays(trip.start, i));
}

export const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const toClock = (m: number) => { const n = ((m % 1440) + 1440) % 1440; return `${p2(Math.floor(n / 60))}:${p2(n % 60)}`; };
/** Start and end in minutes. An end at or before the start runs past midnight. */
export function span(s: { start: string; end: string }): [number, number] {
  const a = mins(s.start);
  if (!s.end) return [a, a];
  const b = mins(s.end);
  return [a, b <= a ? b + 1440 : b];
}
/** "1 h 30 min" */
export const length = (m: number) => [m >= 60 && `${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ');

export const fmt = (d: string, o: Intl.DateTimeFormatOptions) => toDate(d).toLocaleDateString('en-PH', o);
/** "Feb 5" */
export const short = (d: string) => fmt(d, { month: 'short', day: 'numeric' });
/** "Friday, February 5" */
export const long = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
export const weekday = (d: string) => fmt(d, { weekday: 'short' });
/** "3:00 PM" */
export const clock = (t: string) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${p2(m)} ${h < 12 ? 'AM' : 'PM'}`; };
/** "8:00 to 10:00 AM", or "11:30 AM to 1:00 PM" */
export const hours = (a: string, b: string) => `${clock(a).slice(0, clock(a).slice(-2) === clock(b).slice(-2) ? -3 : undefined)} to ${clock(b)}`;
export const monthName = (ym: string) => new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });

/** The dates of a trip in words, and how far off it is. */
export function when(t: { start: string; end: string }): [range: string, left: string] {
  const now = today(), n = daysBetween(t.start, t.end) + 1, to = daysBetween(now, t.start);
  const range = t.start === t.end ? short(t.start) : `${short(t.start)} to ${short(t.end)}`;
  return [range, to > 1 ? `${to} days to go` : to === 1 ? 'Starts tomorrow' : now <= t.end ? `Day ${1 - to} of ${n}` : 'Finished'];
}
