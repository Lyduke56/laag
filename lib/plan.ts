import { mins, span } from './dates';
import type { Category, StayKind, Stop } from './types';

export const CATS: Record<Category, string> = {
  travel: 'Transport', stay: 'Place to stay', food: 'Food', sight: 'Sightseeing', activity: 'Activity', shop: 'Shopping', other: 'Other',
};
export const isCategory = (c: unknown): c is Category => typeof c === 'string' && Object.hasOwn(CATS, c);

type Timed = Pick<Stop, 'date' | 'start' | 'title'>;
export const byTime = (a: Timed, b: Timed) => a.date.localeCompare(b.date) || (a.start || '99').localeCompare(b.start || '99') || a.title.localeCompare(b.title);
export const dayStops = <T extends Timed>(stops: T[], date: string) => stops.filter(s => s.date === date).sort(byTime);

/** Ids of timed stops on one day that overlap another. */
export function clashes(stops: Pick<Stop, 'id' | 'start' | 'end'>[]) {
  const out = new Set<string>(), t = stops.filter(s => s.start);
  t.forEach((a, i) => t.slice(i + 1).forEach(b => {
    const [a1, a2] = span(a), [b1, b2] = span(b);
    if ((a1 < b2 && b1 < a2) || a1 === b1) { out.add(a.id); out.add(b.id); }
  }));
  return out;
}

/** The free stretches of a day in minutes, between 8 AM and 9 PM. Something without an end is taken to last an hour. */
export function freeSlots(stops: Pick<Stop, 'start' | 'end'>[], min = 30, from = 480, to = 1260): [number, number][] {
  const out: [number, number][] = []; let at = from;
  for (const [a, b] of stops.filter(s => s.start).map(s => { const [a, b] = span(s); return [a, s.end ? b : a + 60]; }).sort((x, y) => x[0] - y[0])) {
    if (Math.min(a, to) - at >= min) out.push([at, Math.min(a, to)]);
    at = Math.max(at, b);
  }
  if (to - at >= min) out.push([at, to]);
  return out;
}
/** Whether there is too little time to get from one place to the next: about 30 km/h on roads 40% longer than a straight line. */
export const rushed = (km: number, free: number) => km >= 1 && km * 1.4 / 30 * 60 > free;

export type Lane<T> = { s: T; a: number; b: number; lane: number; of: number };
/** Side-by-side lanes for overlapping blocks. `min` is the shortest height in minutes. */
export function lanes<T extends Timed & { end: string }>(stops: T[], min = 40): Lane<T>[] {
  const items = stops.filter(s => s.start).sort(byTime).map(s => { const [a, b] = span(s); return { s, a, b: Math.max(b, a + min), lane: 0, of: 1 }; });
  let group: Lane<T>[] = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map(g => g.lane + 1)); group.forEach(g => { g.of = n; }); group = []; };
  for (const it of items) {
    if (it.a >= end) close();
    let l = 0; while (group.some(g => g.lane === l && g.b > it.a)) l++;
    it.lane = l; group.push(it); end = Math.max(end, it.b);
  }
  close();
  return items;
}
/** First and last hour the calendar has to show. */
export function hourRange(stops: Stop[], days: string[]): [number, number] {
  const timed = stops.filter(s => s.start && days.includes(s.date));
  return [Math.min(6, ...timed.map(s => Math.floor(mins(s.start) / 60))), Math.max(22, ...timed.map(s => Math.min(24, Math.ceil(span(s)[1] / 60))))];
}

const HINTS: [Category, RegExp][] = [
  ['food', /\b(breakfast|lunch|dinner|brunch|merienda|snacks?|eat|food|restaurant|caf[eé]|coffee|lechon|bbq|ihaw|drinks|kaon|kain)\b/],
  ['stay', /\b(check.?in|check.?out|hotel|hostel|airbnb|resort|homestay|overnight|room|villa|condo(minium)?|apartments?|apartelle|residences?|transient|inn|lodge|pension)\b/],
  ['travel', /\b(ferry|flight|fly|bus|van|jeep(ney)?|taxi|grab|drive|airport|port|pier|boat transfer|depart|arrive|arrival|departure|pick.?up|drop.?off|ride|motor|habal)\b/],
  ['shop', /\b(shop(ping)?|souvenirs?|pasalubong|market|mall|groceries|grocery)\b/],
  ['activity', /\b(swim(ming)?|snorkel(ing|ling)?|div(e|ing)|surf(ing)?|hik(e|ing)|trek(king)?|canyoneering|kayak(ing)?|island hopping|zipline|karaoke|videoke|games?|party)\b/],
  ['sight', /\b(beach|falls|hills?|church|museum|view(point)?|sunset|sunrise|tour|park|temple|shrine|cave|lake|volcano|visit|sanctuary|terraces)\b/],
];
/** Suggests a type from the words in a title; '' when nothing fits. */
export const guessCat = (title: string): Category | '' => HINTS.find(([, re]) => re.test(title.toLowerCase()))?.[0] ?? '';
/** Whether a place the group added sounds like somewhere to sleep, rather than somewhere to eat or see. */
export const sleepable = (name: string) => { const c = guessCat(name); return c === 'stay' || (!c || c === 'sight') && /\b(house|home|balay|bahay)\b/i.test(name); };
/** Which drawing suits a place to stay. */
export const homeKind = (name: string): StayKind => /condo|tower|residence|suites/i.test(name) ? 'tower' : /beach|resort|sea/i.test(name) ? 'beach' : 'house';
