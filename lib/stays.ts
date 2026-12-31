// Finds condos and apartments near a point and estimates the nightly price.
import { hasPin, km } from './places';
import { AREAS, BUILDINGS, PROVINCES, SIZES, type Building, type Range } from './stays-data';
import type { MaybePoint, Point, Stay, StayFilter } from './types';

/** Either a known building, or a place the group typed in (`own`), whose price and pin may be missing. */
export type Lodging = MaybePoint & Pick<Building, 'id' | 'name' | 'area' | 'kind'> & Partial<Pick<Building, 'seen' | 'size' | 'src' | 'perks'>> & Partial<Pick<Stay, 'price' | 'km' | 'url'>> & { own?: boolean };
export type Rate = { lo: number; hi: number };
/** A lodging with its nightly price, `away` km from the point searched. */
export type Found = Lodging & Point & Rate & { away: number };

export const sizeFor = (guests: number) => { const i = SIZES.findIndex(s => guests <= s[2]); return i < 0 ? 3 : i; };
/** Which side of the strait a point is on. */
export const isBohol = (p: Point) => p.lat < 10.25 && p.lng > 123.68 && !(p.lat > 9.93 && p.lng < 123.72);

/** The tightest known area around a point, or the province when none covers it. */
export function areaAt(p: Point) {
  const hit = AREAS.filter(a => km(a, p) <= a.r).sort((a, b) => a.r - b.r)[0];
  return hit || PROVINCES[isBohol(p) ? 'Bohol' : 'Cebu'];
}
const round = (n: number) => Math.round(n / 50) * 50;
/** A price range moved from one unit size to another. */
const resize = ([lo, hi]: Range, from: number, to: number): Rate => { const m = SIZES[to][1] / SIZES[from][1]; return { lo: round(lo * m), hi: round(hi * m) }; };
export function areaRate(p: Point, size: number) {
  const a = areaAt(p), m = SIZES[size][1];
  return { ...a, lo: round(a.rate[0] * m), mid: round(a.rate[1] * m), hi: round(a.rate[2] * m) };
}
/** Nightly range for a lodging. One price seen becomes a range of about 10% under to 30% over. */
export function rate(b: Partial<Lodging>, size: number, at?: Point): Rate {
  if (b.price) return { lo: b.price, hi: b.price };
  if (!b.seen) { // added by the group with no price
    const p = at ?? b; if (!hasPin(p)) throw new Error('A place with no price needs a point to estimate from');
    const a = areaRate(p, size); return { lo: a.lo, hi: a.hi };
  }
  const [lo, hi] = b.seen;
  return resize(hi / lo < 1.15 ? [lo * .9, hi * 1.3] : [lo, hi], b.size ?? 0, size);
}
/** One figure for a range. A price someone typed in is exact, so it is never rounded. */
export const middle = (r: Rate) => r.lo === r.hi ? r.lo : round((r.lo + r.hi) / 2);

/** Lodgings within `radius` km of a point, nearest first, and the next one outside it. */
export function near(p: Point, size: number, radius: number, extra: Lodging[] = []): { list: Found[]; next?: Found } {
  const all = [...extra, ...BUILDINGS].filter(hasPin).map(b => ({ ...b, ...rate(b, size), away: km(p, b) })).sort((a, b) => a.away - b.away);
  return { list: all.filter(b => b.away <= radius), next: all.find(b => b.away > radius) };
}
const AIRPORTS: Point[] = [{ lat: 10.3133, lng: 123.9827 }, { lat: 9.5710, lng: 123.7710 }];
export const FILTERS: [StayFilter, string][] = [['all', 'All'], ['tower', 'City condos'], ['beach', 'By the sea'], ['house', 'Small apartments'], ['cheap', 'Low cost'], ['air', 'Near the airport'], ['saved', 'Saved']];
export const fits = (b: Found, k: StayFilter, saved: Set<string>) => k === 'all' || k === b.kind || (k === 'saved' && saved.has(b.id)) || (k === 'cheap' && b.lo <= 1700) || (k === 'air' && AIRPORTS.some(a => km(a, b) < 7));

/** Sinulog, Cebu City's biggest festival, peaks on the third Sunday of January. */
export function sinulog(date: string, nights: number) {
  const [y, m, d] = date.split('-').map(Number); if (m !== 1) return false;
  const first = new Date(y, 0, 1).getDay(), sun = 15 + (7 - first) % 7;
  return d <= sun && d + nights > sun - 3;
}
/** Search links with the dates and group size filled in. Both sites show live prices and availability. */
export function links(place: string, checkin: string, checkout: string, guests: number) {
  const slug = `${place}, Philippines`.replace(/[^\p{L}\p{N},\- ]/gu, '').split(/,\s*/).map(s => s.trim().replace(/\s+/g, '-')).join('--');
  return {
    airbnb: `https://www.airbnb.com/s/${encodeURIComponent(slug)}/homes?checkin=${checkin}&checkout=${checkout}&adults=${guests}`,
    booking: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(`${place}, Philippines`)}&checkin=${checkin}&checkout=${checkout}&group_adults=${guests}&no_rooms=1&nflt=ht_id%3D201`,
  };
}
