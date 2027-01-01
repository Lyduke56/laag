// Everything a visitor can do. Each action reads the latest state, saves if it has to, then updates the view.
import { clean, cleanState, emptyState, type Raw } from './clean';
import { clock, iso, short, today } from './dates';
import { saveFile } from './files';
import { toICS } from './ics';
import { cash, toPay, type Payment } from './money';
import { burst } from './motion';
import { hasPin } from './places';
import { MIN_PAGE, maxPage } from './panel';
import { current, firstUi, isOpen, mapHandle, saveLandmarks, saveWidths, usePlanner, type Form, type Snap } from './planner';
import { guessCat } from './plan';
import { sampleTrip } from './sample';
import { days, frame, located, mapped, openNights, personName, placeText, type Ui } from './selectors';
import { plural, uid } from './text';
import type { CollectionName, Collections, Expense, MaybePoint, Place, Spot, Stop, Tab } from './types';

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
/** Sets how wide the panel is on one tab of a wide screen; null goes back to the usual width. */
export function resizePanel(tab: Tab, width: number | null) {
  const widths = { ...get().widths }; if (width === null) delete widths[tab]; else widths[tab] = Math.round(Math.max(MIN_PAGE, Math.min(maxPage(), width)));
  set({ widths }); saveWidths(widths); if (tab === 'plan' || tab === 'stays') fitMap();
}
export function go(tab: Tab) {
  const again = current().ui.tab === tab;
  setUi({ tab, ...(again && tab === 'plan' ? { day: 'all', sel: '' } : {}) });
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
/** Shows the whole route, where the group sleeps, or the place being considered. */
export function fitMap() {
  const map = mapHandle.current, { S, dest } = get(); if (!map) return;
  if (!isOpen(S)) return map.visit(dest);
  map.fit(frame(S, mapped(S, current().ui)));
}
/** Shows or hides the landmarks the trip is not about, and remembers it on this device. */
export function toggleLandmarks() { const { S, landmarks } = get(), on = !(landmarks ?? !(isOpen(S) && located(S))); set({ landmarks: on }); saveLandmarks(on); }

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
  if (tab === 'budget') newExpense(); else if (tab === 'group') openForm({ kind: 'person', item: {} }); else if (tab === 'stays') newStop({ cat: 'stay', start: '14:00', date: openNights(current().S)[0] ?? current().S.trip.start }); else newStop();
}

/* ---------- items ---------- */
export const newId = uid;
export { cleaned };
export async function remove<C extends CollectionName>(c: C, item: Collections[C], name: string) {
  const { store } = current();
  if (await attempt(() => store.del(c, item.id))) { closeForm(); notify(`Deleted ${name}`, () => store.put(c, item)); }
}
/** Opens a copy to change, such as the same breakfast on another day. */
export const copyStop = (s: Stop) => newStop({ ...s, id: undefined, booked: false });
export function toggleBooked(s: Stop, el: Element) { if (!s.booked) burst(el); void put('stops', { ...s, booked: !s.booked }); }
export async function moveStop(s: Stop, to: Pick<Stop, 'date' | 'start' | 'end'>) {
  const { store } = current(), ok = await put('stops', { ...s, ...to });
  const ends = to.date === s.date && to.start === s.start;
  if (ok) notify(ends ? `${s.title} now ends at ${clock(to.end)}` : `Moved to ${short(to.date)}${to.start && `, ${clock(to.start)}`}`, () => store.put('stops', s));
}
export async function payBack(p: Payment) {
  const { S, store } = current(), x = cleaned('expenses', { id: uid(), title: 'Paid back', amount: p.amount, date: today(), payer: p.from, split: [p.to], cat: 'other', transfer: true });
  if (await put('expenses', x)) notify(`${personName(S, p.from)} paid ${personName(S, p.to)} ${cash(p.amount)}`, () => store.del('expenses', x.id));
}
export const undoPayBack = (id: string) => attempt(() => current().store.del('expenses', id));

/* ---------- places to stay ---------- */
/** Anything with a name that the group could sleep at. */
export type Sleepable = MaybePoint & { name: string; place: string; km: number; price?: number; url?: string };
const checkIn = (p: Sleepable, date: string): Partial<Stop> => ({ title: `Check in: ${p.name}`, cat: 'stay', date, start: '14:00', place: p.place || p.name, lat: p.lat, lng: p.lng, km: p.km });
/** Opens the form for checking in to a place, so its time and cost can be added. */
export const checkInTo = (p: Sleepable) => openForm({ kind: 'stop', item: checkIn(p, openNights(current().S)[0] ?? current().S.trip.start) });
/** Puts a place to stay in the plan, from the first night that has none. */
export async function stayAt(p: Sleepable) {
  const { S, store } = current(), nights = openNights(S), date = nights[0] ?? S.trip.start;
  const s = cleaned('stops', { ...checkIn(p, date), id: uid(), cost: (p.price ?? 0) * Math.max(1, nights.length), notes: p.url ?? '' });
  if (await put('stops', s)) { closeForm(); notify(`Staying at ${p.name} from ${short(date)}`, () => store.del('stops', s.id)); }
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
