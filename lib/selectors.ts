// Questions about the current trip. Everything here is a pure function of the state it is given.
import { addDays, daysBetween, isDate, today, tripDays } from './dates';
import { hasPin } from './places';
import { dayStops } from './plan';
import { BUILDINGS, SIZES } from './stays-data';
import { areaRate, fits, middle, near, sizeFor, type Found, type Lodging, type Rate } from './stays';
import type { OpenTrip, Point, Stay, StayQuery, Stop, Tab, TripState } from './types';

/** What the visitor is looking at. `day` is a date, 'all', or '' before anyone has chosen. */
export type Ui = { tab: Tab; day: string; sel: string; cal: 'hours' | 'month'; stay: Partial<StayQuery> | null };

export const days = (S: TripState) => tripDays(S.trip);
/** The chosen day and activity, corrected for a trip that may have changed under them. */
export function resolve(S: OpenTrip, ui: Ui): Ui {
  const ds = days(S), now = today();
  const day = ui.day === 'all' || ds.includes(ui.day) ? ui.day : ds.includes(now) ? now : 'all';
  return { ...ui, day, sel: S.stops.some(s => s.id === ui.sel && (day === 'all' || s.date === day)) ? ui.sel : '' };
}

const tone = (i: number) => `var(--d${i % 7 + 1})`;
/** Every day has one colour, used in the day strip, on the map and in the calendar. */
export const dayColor = (S: TripState, d: string) => { const i = days(S).indexOf(d); return i < 0 ? 'var(--mute)' : tone(i); };
export const personColor = (S: TripState, id: string) => tone(Math.max(0, S.people.findIndex(p => p.id === id)));
export const personName = (S: TripState, id: string) => S.people.find(p => p.id === id)?.name || 'Someone who left';

/** Nights with no place to stay yet: everything before the first "Place to stay" in the plan. */
export function openNights(S: TripState) {
  const ds = days(S), first = S.stops.filter(s => s.cat === 'stay' && ds.includes(s.date)).map(s => s.date).sort()[0];
  return ds.slice(0, -1).filter(d => !first || d < first);
}
/** The last pinned stop of a day: where the group ends up that night. */
export const lastPin = (S: TripState, d: string): (Stop & Point) | undefined => dayStops(S.stops, d).filter(hasPin).at(-1);

const CEBU = { name: 'Cebu IT Park', area: 'Cebu City', lat: 10.3303, lng: 123.9067 };
/** The stay search, with whatever has not been chosen filled in from the plan. */
export function stayQuery(S: OpenTrip, chosen: Partial<StayQuery> | null): StayQuery {
  const q = chosen ?? {}, at = isDate(q.in) ? q.in : openNights(S)[0] || S.trip.start, guests = q.guests || Math.max(1, S.people.length || 2);
  const search = {
    in: at, nights: q.nights || Math.max(1, Math.min(2, daysBetween(at, S.trip.end) || 1)), guests, size: q.size ?? sizeFor(guests), radius: q.radius || 5, kind: q.kind || 'all' as const,
  };
  if (hasPin(q)) return { ...search, name: q.name ?? '', area: q.area ?? '', lat: q.lat, lng: q.lng };
  const p = lastPin(S, at) || days(S).map(d => lastPin(S, d)).find(p => !!p);
  if (p) return { ...search, name: p.place || p.title, area: '', lat: p.lat, lng: p.lng };
  return hasPin(S.trip) ? { ...search, name: S.trip.place, area: '', lat: S.trip.lat, lng: S.trip.lng } : { ...search, ...CEBU };
}
export const checkOut = (q: StayQuery) => addDays(q.in, q.nights);
export const placeText = (q: Pick<StayQuery, 'name' | 'area'>) => q.area && !q.name.includes(q.area) ? `${q.name}, ${q.area}` : q.name;
/** How many units of the chosen size the group needs. */
export const units = (q: Pick<StayQuery, 'guests' | 'size'>) => Math.ceil(q.guests / SIZES[q.size][2]);

const asLodging = (s: Stay): Lodging => ({ ...s, area: s.place, own: true });
export const savedIds = (S: TripState) => new Set(S.stays.map(s => s.ref || s.id));
export const savedStay = (S: TripState, id: string) => S.stays.find(s => (s.ref || s.id) === id);
export function findHome(S: TripState, id: string): Lodging | undefined {
  const own = S.stays.find(s => s.id === id);
  return BUILDINGS.find(b => b.id === id) ?? (own && asLodging(own));
}
/** Everything the Stays tab and its map need, worked out once. */
export function stayResults(S: OpenTrip, q: StayQuery) {
  const saved = savedIds(S), own = S.stays.filter(s => !s.ref).map(asLodging).map(s => hasPin(s) ? s : { ...s, lat: q.lat, lng: q.lng });
  // Nothing inside the circle? Widen it to the nearest place, up to 25 km, and say so.
  let { list, next } = near(q, q.size, q.radius, own), reach = q.radius;
  if (!list.length && next && next.away <= 25) { reach = Math.ceil(next.away + 1); ({ list, next } = near(q, q.size, reach, own)); }
  // Saved places always show under "Saved", however far away they are.
  const shown: Found[] = q.kind === 'saved' ? near(q, q.size, 9e3, own).list.filter(b => saved.has(b.id)) : list.filter(b => fits(b, q.kind, saved));
  return { saved, area: areaRate(q, q.size), next, reach, inside: list.length, list: shown };
}
/** How many nightly prices the group pays: every night, for every unit. A place someone found is priced as a whole. */
export const nightsCharged = (b: Lodging, q: StayQuery) => q.nights * (b.own ? 1 : units(q));
/** Price for the whole group and stay. */
export const stayTotal = (b: Lodging & Rate, q: StayQuery) => middle(b) * nightsCharged(b, q);
