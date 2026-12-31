// Shared state and the small helpers every view uses.
import * as X from './logic.js';
import { sizeFor, SIZES, BUILDINGS } from './stays.js';
export const app = { S: null, store: null, ui: { tab: 'plan', day: '', sel: '', cal: 'hours', stay: null } };
export const $ = id => document.getElementById(id);
export const today = () => X.iso(new Date());
export const days = () => X.tripDays(app.S?.trip);
/** Every day has one colour, used in the day strip, on the map and in the calendar. */
export const dayColor = d => { const i = days().indexOf(d); return i < 0 ? 'var(--mute)' : `var(--d${i % 7 + 1})`; };
export const personColor = id => `var(--d${Math.max(0, app.S.people.findIndex(p => p.id === id)) % 7 + 1})`;
export const person = id => app.S.people.find(p => p.id === id)?.name || 'Someone who left';
export const cash = n => X.money(n);
export const fmt = (d, o) => X.toDate(d).toLocaleDateString('en-PH', o);
export const short = d => fmt(d, { month: 'short', day: 'numeric' });
export const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const town = s => s?.place?.split(',')[0] || '';
export const avatar = (id, cls = '') => `<span class="av ${cls}" style="--c:${personColor(id)}" title="${X.esc(person(id))}">${X.esc(X.initials(person(id)))}</span>`;
export const ICON = { travel: 'bus', stay: 'bed-double', food: 'utensils', sight: 'camera', activity: 'waves', shop: 'shopping-bag', other: 'ticket' };

/* ---------- where to sleep ---------- */
/** Nights with no place to stay yet: everything before the first "Place to stay" in the plan. */
export function openNights() {
  const ds = days(), first = app.S.stops.filter(s => s.cat === 'stay' && ds.includes(s.date)).map(s => s.date).sort()[0];
  return ds.slice(0, -1).filter(d => !first || d < first);
}
/** The last pinned stop of a day: where the group ends up that night. */
export const lastPin = d => X.dayStops(app.S.stops, d).filter(X.hasPin).at(-1);
const CEBU = { name: 'Cebu IT Park', area: 'Cebu City', lat: 10.3303, lng: 123.9067 };
/** The current stay search, with gaps filled from the plan. */
export function stayQuery() {
  const { S, ui } = app, ds = days(), q = ui.stay ||= {};
  if (!X.isDate(q.in)) q.in = openNights()[0] || S.trip.start;
  q.nights ||= Math.max(1, Math.min(2, X.daysBetween(q.in, S.trip.end) || 1));
  q.guests ||= Math.max(1, S.people.length || 2); q.size ??= sizeFor(q.guests); q.radius ||= 5; q.kind ||= 'all';
  if (!X.hasPin(q)) {
    const p = lastPin(q.in) || ds.map(lastPin).find(Boolean);
    Object.assign(q, p ? { name: p.place || p.title, area: '', lat: p.lat, lng: p.lng } : X.hasPin(S.trip) ? { name: S.trip.place, area: '', lat: S.trip.lat, lng: S.trip.lng } : CEBU);
  }
  return q;
}
export const units = q => Math.ceil(q.guests / SIZES[q.size][2]);
export const savedIds = () => new Set(app.S.stays.map(s => s.ref || s.id));
export const findHome = id => { const b = BUILDINGS.find(x => x.id === id), own = app.S.stays.find(x => x.id === id); return b || own && { ...own, area: own.place, own: true }; };
