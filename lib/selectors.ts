// Questions about the current trip. Everything here is a pure function of the state it is given.
import { today, tripDays } from './dates';
import { hasPin, km, SAME, town } from './places';
import { byTime, dayStops, sleepable } from './plan';
import { SPOTS } from './region';
import type { MaybePoint, OpenTrip, Place, Point, Spot, Stop, Tab, TripState } from './types';

/** What the visitor is looking at. `day` is a date, 'all', or '' before anyone has chosen. */
export type Ui = { tab: Tab; day: string; sel: string; cal: 'hours' | 'month' };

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

/** A place the group sleeps, from check-in to check-out: an activity in the plan, or a location they added. */
export type Sleep = MaybePoint & { name: string; place: string; from: string; to: string; stop?: Stop; spot?: Spot };
const stayStops = (S: TripState) => { const ds = days(S); return S.stops.filter(s => s.cat === 'stay' && ds.includes(s.date) && !/check.?out/i.test(s.title)).sort(byTime); };
/** Where the group sleeps, in order. With nothing in the plan, the location they added that sounds like a place to stay counts. */
export function sleeps(S: OpenTrip): Sleep[] {
  const { trip } = S, stops = stayStops(S);
  if (stops.length) return stops.map((stop, i) => ({ name: stop.title.replace(/^check.?in( (at|to))?\b[:,]?\s*/i, '') || (hasPin(stop) && S.spots.find(s => km(s, stop) < SAME)?.name) || town(stop) || 'A place to stay', place: stop.place, lat: stop.lat, lng: stop.lng, from: stop.date, to: stops[i + 1]?.date ?? trip.end, stop }));
  const spot = S.spots.find(s => sleepable(s.name) || (hasPin(trip) && km(s, trip) < SAME));
  return spot ? [{ name: spot.name, place: spot.place, lat: spot.lat, lng: spot.lng, from: trip.start, to: trip.end, spot }] : [];
}
/** Nights with no place to stay yet: everything before the first one. */
export function openNights(S: OpenTrip) { const first = sleeps(S)[0]?.from; return days(S).slice(0, -1).filter(d => !first || d < first); }
/** The activities the map is about: the open day's, or the places to stay. */
export const mapped = (S: OpenTrip, ui: Ui) => ui.tab === 'stays' ? sleeps(S).flatMap(s => s.stop ?? []) : S.stops.filter(s => ui.tab !== 'plan' || ui.day === 'all' || s.date === ui.day);
/** The last pinned stop of a day: where the group ends up that night. */
export const lastPin = (S: TripState, d: string): (Stop & Point) | undefined => dayStops(S.stops, d).filter(hasPin).at(-1);

/** What the map should show: every point in `at`, no closer than `zoom`. No points means the whole region. */
export type Frame = { at: [lat: number, lng: number][]; zoom: number };
/** Whether the trip says where it is: its own place, a place the group added or a pinned activity. */
export const located = (S: OpenTrip) => hasPin(S.trip) || S.spots.length > 0 || S.stops.some(hasPin);
/** Frames some activities with the trip's own place when that is close by, or just the place when none are pinned. */
export function frame(S: OpenTrip, stops: Stop[]): Frame {
  const { trip } = S, pins = stops.filter(hasPin), by = (p: Point, list: Point[], far: number) => list.some(q => km(p, q) <= far);
  const spots = S.spots.filter(s => pins.length ? by(s, pins, 10) : !hasPin(trip) || by(s, [trip], 15));
  const places: Point[] = [...pins, ...hasPin(trip) && (!pins.length || by(trip, pins, 10)) ? [trip] : []];
  // An estimated place is framed with its whole circle.
  const around = spots.flatMap((s): Point[] => { const d = s.km / 111; return d ? [{ lat: s.lat - d, lng: s.lng - d }, { lat: s.lat + d, lng: s.lng + d }] : [s]; });
  // A trip that only names a town is shown from a little further away.
  return { at: [...places, ...around].map(p => [p.lat, p.lng]), zoom: pins.length || spots.length ? 14 : 13 };
}
/** The trip's place, when no landmark or added place already marks it on the map. */
export function unmarked(S: OpenTrip): Place | null {
  const { trip } = S; if (!hasPin(trip) || S.spots.some(s => km(s, trip) < SAME) || SPOTS.some(([, , lat, lng, art]) => art && km({ lat, lng }, trip) < SAME)) return null;
  return { name: town(trip) || trip.name, area: trip.place.split(',').slice(1).join(',').trim(), lat: trip.lat, lng: trip.lng };
}
export const placeText = (p: Pick<Place, 'name' | 'area'>) => p.area && !p.name.includes(p.area) ? `${p.name}, ${p.area}` : p.name;
