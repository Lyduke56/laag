// Everything a visitor can do. Each action reads the latest state, saves if it has to, then updates the view.
import { clean, cleanState, emptyState, type Raw } from './clean';
import { clock, iso, short, today } from './dates';
import { saveFile } from './files';
import { toICS } from './ics';
import { cash, toPay, type Payment } from './money';
import { beat, burst } from './motion';
import { hasPin } from './places';
import { current, firstUi, isOpen, mapHandle, usePlanner, type Form, type Snap } from './planner';
import { guessCat } from './plan';
import { sampleTrip } from './sample';
import { days, findHome, lastPin, nightsCharged, openNights, personName, placeText, savedStay, stayQuery, stayResults, stayTotal, type Ui } from './selectors';
import { rate } from './stays';
import { BUILDINGS } from './stays-data';
import { plural, uid } from './text';
import type { CollectionName, Collections, Expense, Place, Spot, StayFilter, StayQuery, Stop, Tab } from './types';

const set = usePlanner.setState, get = usePlanner.getState;
let key = 0, toastTimer: ReturnType<typeof setTimeout>, closeTimer: ReturnType<typeof setTimeout>;

/* ---------- messages and saving ---------- */
export function notify(text: string, undo?: () => Promise<void>) {
  clearTimeout(toastTimer); set(p => ({ toast: { key: ++key, text, undo, inDialog: !!p.form && !p.closing } }));
  toastTimer = setTimeout(hideToast, undo ? 8000 : 5000);
}
export const hideToast = () => { clearTimeout(toastTimer); set({ toast: null }); };
/** Runs a save. Says so and returns false when it did not work. */
export async function attempt(save: () => Promise<void>) {
  try { await save(); return true; } catch (e) {
    console.error(e);
    notify(get().store?.mode === 'shared' ? 'That did not save. Check your connection, then try again.' : 'That did not save. This browser is out of space or blocks storage for this page.');
    return false;
  }
}
const put = <C extends CollectionName>(c: C, item: Collections[C]) => attempt(() => current().store.put(c, item));
/** Cleans something typed into a form and saves it. */
const cleaned = <C extends CollectionName>(c: C, raw: Raw): Collections[C] => { const item = clean[c](raw); if (!item) throw new Error(`Unusable ${c} item`); return item; };

/* ---------- moving around ---------- */
const setUi = (patch: Partial<Ui>) => set(s => ({ ui: { ...s.ui, ...patch } }));
export const setSnap = (snap: Snap) => { if (snap !== get().snap) set({ snap }); };
export function go(tab: Tab) {
  const { S, ui } = current(), again = ui.tab === tab;
  // Fix the search when the tab opens, so saving things does not move it.
  setUi({ tab, ...(tab === 'stays' ? { stay: stayQuery(S, ui.stay) } : {}), ...(again && tab === 'plan' ? { day: 'all', sel: '' } : {}) });
  setSnap(tab === 'plan' || tab === 'stays' ? 'half' : 'full');
}
export function goDay(day: string) { setUi({ tab: 'plan', day, sel: '' }); if (get().snap === 'full') setSnap('half'); }
export function stepDay(by: 1 | -1) {
  const { S, ui } = current(), order = ['all', ...days(S)], next = order[order.indexOf(ui.day) + by];
  if (next) goDay(next); return !!next;
}
export function toggleStop(s: Stop) {
  const sel = current().ui.sel === s.id ? '' : s.id; setUi({ sel });
  if (sel && hasPin(s)) mapHandle.current?.focus(s);
}
/** Opens an activity from the map or a reminder. */
export function pick(id: string) {
  const s = current().S.stops.find(x => x.id === id); if (!s) return;
  setUi({ tab: 'plan', day: s.date, sel: id }); if (get().snap === 'peek') setSnap('half');
  requestAnimationFrame(() => document.querySelector('.stop.open')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
}
export const setCalendar = (cal: Ui['cal']) => setUi({ cal });
export const hover = (id: string, on: 'map' | 'list') => { const h = get().hover; if (h.id !== id || h.on !== on) set({ hover: { id, on } }); };
/** Shows the whole route, the stays, or the place being considered. */
export function fitMap() {
  const map = mapHandle.current, { S, dest } = get(); if (!map) return;
  if (!isOpen(S)) return map.visit(dest);
  const { ui } = current(); if (ui.tab === 'stays') return map.around();
  map.fit(S.stops.filter(s => ui.day === 'all' || s.date === ui.day).filter(hasPin).map(s => [s.lat, s.lng]), S.trip);
}

/* ---------- dialogs ---------- */
export function openForm(form: Form) { clearTimeout(closeTimer); set({ form: { ...form, key: ++key }, closing: false }); }
export function closeForm(instantly = false) {
  if (!get().form) return;
  if (instantly) { clearTimeout(closeTimer); set({ form: null, closing: false }); return; }
  set({ closing: true }); clearTimeout(closeTimer); closeTimer = setTimeout(() => set({ form: null, closing: false }), 200);
}
export function newStop(item: Partial<Stop> = {}, guess = false) {
  const { S, ui } = current(), ds = days(S);
  openForm({ kind: 'stop', item: { date: ds.includes(ui.day) ? ui.day : ds[0], ...item }, guess });
}
export function newExpense(item: Partial<Expense> = {}) {
  const { people } = current().S;
  if (people.length) return openForm({ kind: 'expense', item: { payer: people[0].id, ...item } });
  openForm({ kind: 'person', item: {} }); notify('Add who is coming first, then log the expense.');
}
export const logPayment = (s: Stop) => newExpense({ title: s.title, amount: toPay(s, current().S.expenses), cat: s.cat, stopId: s.id });
export const openSpot = (s: Spot) => openForm({ kind: 'spot', place: { name: s.name, area: s.place, lat: s.lat, lng: s.lng, km: s.km, url: s.url, own: true }, spot: s });
/** The round plus button adds whatever the open tab is about. */
export function add() {
  const { tab } = current().ui;
  if (tab === 'budget') newExpense(); else if (tab === 'group') openForm({ kind: 'person', item: {} }); else if (tab === 'stays') openForm({ kind: 'found', item: {} }); else newStop();
}

/* ---------- items ---------- */
export const newId = uid;
export { cleaned };
export async function remove<C extends CollectionName>(c: C, item: Collections[C], name: string) {
  const { store } = current();
  if (await attempt(() => store.del(c, item.id))) { closeForm(); notify(`Deleted ${name}`, () => store.put(c, item)); }
}
export function toggleBooked(s: Stop, el: Element) { if (!s.booked) burst(el); void put('stops', { ...s, booked: !s.booked }); }
export async function moveStop(s: Stop, to: Pick<Stop, 'date' | 'start' | 'end'>) {
  const { store } = current(), ok = await put('stops', { ...s, ...to });
  if (ok) notify(`Moved to ${short(to.date)}, ${clock(to.start)}`, () => store.put('stops', s));
}
export async function payBack(p: Payment) {
  const { S, store } = current(), x = cleaned('expenses', { id: uid(), title: 'Paid back', amount: p.amount, date: today(), payer: p.from, split: [p.to], cat: 'other', transfer: true });
  if (await put('expenses', x)) notify(`${personName(S, p.from)} paid ${personName(S, p.to)} ${cash(p.amount)}`, () => store.del('expenses', x.id));
}
export const undoPayBack = (id: string) => attempt(() => current().store.del('expenses', id));

/* ---------- places to stay ---------- */
export function setStay(patch: Partial<StayQuery>) { const { S, ui } = current(); setUi({ stay: { ...stayQuery(S, ui.stay), ...patch } }); }
export const filterStays = (kind: StayFilter) => setStay({ kind });
/** Looks for somewhere to sleep on a night that has nowhere yet. */
export function sleepOn(d: string) {
  const { S } = current(), p = lastPin(S, d) || S.stops.find(hasPin), left = openNights(S).filter(x => x >= d).length || 1;
  setStay({ in: d, nights: Math.min(left, 2), kind: 'all', ...(p && hasPin(p) ? { name: p.place || p.title, area: '', lat: p.lat, lng: p.lng } : {}) }); go('stays');
}
export function stayNear(p: Place) { setStay({ name: p.name, area: p.area, lat: p.lat, lng: p.lng, kind: 'all' }); closeForm(); go('stays'); }
/** Widens the search to reach the next known place, or moves to it when it is far away. */
export function widenStays() {
  const { S, ui } = current(), { next } = stayResults(S, stayQuery(S, ui.stay)); if (!next) return;
  if (next.away > 25) setStay({ name: next.area || next.name, area: '', lat: next.lat, lng: next.lng, radius: 5, kind: 'all' });
  else setStay({ radius: [10, 25].find(r => r >= next.away) ?? 25, kind: 'all' });
}
export async function toggleSaved(id: string, el: Element) {
  const { S, store } = current(), old = savedStay(S, id);
  if (old) { if (await attempt(() => store.del('stays', old.id))) notify(`Removed ${old.name}`, () => store.put('stays', old)); return; }
  const b = BUILDINGS.find(x => x.id === id); if (!b) return;
  beat(el); burst(el);
  if (await put('stays', cleaned('stays', { id: `b-${id}`, ref: id, name: b.name, place: b.area, lat: b.lat, lng: b.lng, kind: b.kind }))) notify(`Saved ${b.name} for the group`);
}
export function toggleVote(stayId: string, who: string, el: Element) {
  const s = current().S.stays.find(x => x.id === stayId); if (!s) return;
  const on = s.votes.includes(who); if (!on) burst(el);
  void attempt(() => current().store.vote(stayId, who, !on));
}
/** Adds a stay to the plan as an activity on the check-in day. */
export async function planStay(id: string) {
  const { S, ui, store } = current(), b = findHome(S, id), q = stayQuery(S, ui.stay); if (!b) return;
  const r = rate(b, q.size, hasPin(b) ? b : q), nights = plural(q.nights, 'night'), link = b.url ? ` ${b.url}` : '', times = nightsCharged(b, q);
  const notes = b.own && b.price ? `${nights} at ${cash(b.price)} a night.${link}` : `Estimate for ${nights}: ${cash(r.lo * times)} to ${cash(r.hi * times)}. ${b.own ? `Ask for the real price.${link}` : 'Check the live price before booking.'}`;
  const s = cleaned('stops', { id: uid(), title: `Check in: ${b.name}`, cat: 'stay', date: q.in, start: '14:00', place: b.own ? b.area : `${b.name}, ${b.area}`, lat: b.lat, lng: b.lng, km: b.km, cost: stayTotal({ ...b, ...r }, q), notes });
  if (!await put('stops', s)) return;
  closeForm(); if (get().snap === 'full') setSnap('half');
  setUi({ tab: 'plan', day: days(S).includes(s.date) ? s.date : 'all', sel: s.id }); notify(`Added ${b.name} to ${short(s.date)}`, () => store.del('stops', s.id));
}
export const planPlace = (p: Place) => newStop({ title: p.name, cat: guessCat(p.name) || 'sight', place: placeText(p).slice(0, 160), lat: p.lat, lng: p.lng, km: p.km ?? 0 });

/* ---------- the whole trip ---------- */
const reset = () => set({ ui: firstUi(), dest: null });
/** The first screen's choice of where to go. */
export function choose(p: Place) { set({ dest: p }); mapHandle.current?.visit(p); }
export const newTrip = () => { const d = get().dest; openForm({ kind: 'trip', item: d ? { name: `${d.name} trip`, place: placeText(d), lat: d.lat, lng: d.lng } : {} }); };
export async function openSample() {
  const d = new Date(); d.setDate(d.getDate() + 30 + (10 - d.getDay()) % 7); // a Friday, about a month away
  const { store } = get(); if (store && await attempt(() => store.replaceAll(sampleTrip(iso(d))))) reset();
}
const wipe = async () => { await current().store.replaceAll(emptyState()); reset(); };
export const clearSample = () => openForm({ kind: 'confirm', title: 'Clear the sample trip?', text: 'The sample activities, people and expenses are removed, so you can start your own.', yes: 'Clear sample', run: wipe });
export const deleteTrip = () => openForm({ kind: 'confirm', title: 'Delete this trip?', text: 'All activities, people and expenses are removed. This cannot be undone, so download a backup first if you may need it.', yes: 'Delete trip', run: wipe });

const slug = (name: string) => name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'trip';
export const downloadCalendar = () => { const { trip, stops } = current().S; saveFile(`${slug(trip.name)}.ics`, toICS(trip, stops), 'text/calendar'); };
export const downloadBackup = () => { const { S } = current(); saveFile(`${slug(S.trip.name)}.json`, JSON.stringify({ app: 'group-trip-planner', version: 1, ...S }, null, 2), 'application/json'); };
/** Reads a backup and asks before replacing the trip. False when the file is something else. */
export async function restore(file: File) {
  let next; try { next = cleanState(JSON.parse(await file.text())); } catch { return false; }
  if (!next.trip) return false;
  const saved = next;
  openForm({ kind: 'confirm', title: `Restore "${next.trip.name}"?`, text: `The current trip is replaced${get().store?.mode === 'shared' ? ' for everyone' : ''} with ${plural(next.stops.length, 'activity', 'activities')} and ${plural(next.expenses.length, 'expense')} from the backup.`, yes: 'Restore', run: async () => { await current().store.replaceAll(saved); reset(); } });
  return true;
}
