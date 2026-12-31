// Everything that enters the app from a file or storage is cleaned here. Nothing about its shape is trusted.
import { isDate, isTime } from './dates';
import { hasPin, inPH } from './places';
import { isCategory } from './plan';
import { uid } from './text';
import type { CollectionName, Collections, MaybePoint, StayKind, Trip, TripState } from './types';

export const COLLECTIONS: CollectionName[] = ['people', 'stops', 'expenses', 'stays', 'spots'];
export const emptyState = (): TripState => ({ trip: null, people: [], stops: [], expenses: [], stays: [], spots: [] });

export type Raw = Record<string, unknown>;
const str = (v: unknown, n = 300) => typeof v === 'string' ? v.slice(0, n) : '';
const num = (v: unknown) => { const n = v === '' || v == null ? NaN : Number(v); return Number.isFinite(n) ? n : null; };
const id = (v: unknown) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : uid();
const pos = (v: unknown) => Math.max(0, num(v) || 0);
const strings = (v: unknown) => Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const https = (v: unknown, n: number) => typeof v === 'string' && /^https:\/\//.test(v) ? str(v, n) : '';
const cat = (v: unknown) => isCategory(v) ? v : 'other';
const kind = (v: unknown): StayKind => v === 'tower' || v === 'beach' ? v : 'house';
/** Coordinates in the Philippines, or none. */
const pin = (s: Raw): MaybePoint => { const p = { lat: num(s.lat), lng: num(s.lng) }; return hasPin(p) && inPH(p.lat, p.lng) ? p : { lat: null, lng: null }; };
/** The same with `km`, how far off an estimated pin may be. */
const estimated = (s: Raw) => { const p = pin(s); return { ...p, km: hasPin(p) ? Math.min(60, pos(s.km)) : 0 }; };

export function cleanTrip(v: unknown): Trip | null {
  const t = v as Raw | null | undefined;
  if (!t || !isDate(t.start) || !isDate(t.end) || t.end < t.start) return null;
  return { name: str(t.name, 80) || 'Our trip', start: t.start, end: t.end, budget: pos(t.budget), place: str(t.place, 120), ...pin(t), sample: !!t.sample };
}
export const clean: { [C in CollectionName]: (v: Raw) => Collections[C] | null } = {
  people: p => ({ id: id(p.id), name: str(p.name, 40) || 'Someone' }),
  stops: s => isDate(s.date) ? {
    id: id(s.id), title: str(s.title, 120) || 'Untitled', cat: cat(s.cat), date: s.date, start: isTime(s.start) ? s.start : '', end: isTime(s.start) && isTime(s.end) ? s.end : '',
    place: str(s.place, 160), ...estimated(s), cost: pos(s.cost), booked: !!s.booked, notes: str(s.notes, 2000),
  } : null,
  expenses: e => ({
    id: id(e.id), title: str(e.title, 120) || 'Expense', cat: cat(e.cat), amount: pos(e.amount), date: isDate(e.date) ? e.date : '', payer: str(e.payer, 64), split: strings(e.split),
    stopId: str(e.stopId, 64), partial: !!e.partial, transfer: !!e.transfer,
  }),
  spots: s => { const p = { id: id(s.id), name: str(s.name, 120) || 'Our place', place: str(s.place, 200), ...estimated(s), url: https(s.url, 500), notes: str(s.notes, 1000) }; return hasPin(p) ? p : null; },
  stays: s => ({
    id: id(s.id), ref: str(s.ref, 40), name: str(s.name, 120) || 'A place to stay', url: https(s.url, 1000), price: pos(s.price), place: str(s.place, 160), ...estimated(s), kind: kind(s.kind),
    votes: strings(s.votes).slice(0, 60),
  }),
};

const list = <C extends CollectionName>(c: C, v: unknown) => (Array.isArray(v) ? v : []).flatMap(x => { const item = x && typeof x === 'object' ? clean[c](x as Raw) : null; return item ? [item] : []; });
/** Everything in a saved trip or a backup, with whatever cannot be used left out. */
export function cleanState(v: unknown): TripState {
  const d = (v && typeof v === 'object' ? v : {}) as Raw;
  return { trip: cleanTrip(d.trip), people: list('people', d.people), stops: list('stops', d.stops), expenses: list('expenses', d.expenses), stays: list('stays', d.stays), spots: list('spots', d.spots) };
}
