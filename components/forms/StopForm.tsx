import { useState } from 'react';
import { cleaned, newId, remove } from '@/lib/actions';
import { clock, hours, length, mins, short, span, toClock } from '@/lib/dates';
import { cash } from '@/lib/money';
import { hasPin } from '@/lib/places';
import { clashes, dayStops, freeSlots, guessCat } from '@/lib/plan';
import { usePlanner } from '@/lib/planner';
import { days } from '@/lib/selectors';
import { plural } from '@/lib/text';
import type { Category, Stop } from '@/lib/types';
import { amountText, CategoryChips, DayChips, Field, NotesField, PesoField, Toggle } from './fields';
import { FormShell, type Outcome } from './FormShell';
import { PlaceField, pinnedFrom } from './PlaceField';

export function StopForm({ item, guess = false }: { item: Partial<Stop>; guess?: boolean }) {
  const S = usePlanner(s => s.S)!, store = usePlanner(s => s.store)!, ds = days(S), old = S.stops.find(s => s.id === item.id);
  const [title, setTitle] = useState(item.title ?? ''), [cat, setCat] = useState<Category>(item.cat ?? 'activity'), [date, setDate] = useState(item.date ?? ds[0]);
  const [start, setStart] = useState(item.start ?? ''), [end, setEnd] = useState(item.end ?? ''), [spot, setSpot] = useState(() => pinnedFrom(item));
  const [cost, setCost] = useState(amountText(item.cost)), [booked, setBooked] = useState(!!item.booked), [notes, setNotes] = useState(item.notes ?? '');
  // The type follows the title until someone picks one.
  const [auto, setAuto] = useState(!item.id && (!item.cat || guess));
  const [near] = useState(() => [...S.stops].reverse().find(hasPin) ?? S.trip), n = S.people.length, stay = item.cat === 'stay' && !guess;
  const save = (): Outcome => {
    if (end && !start) return { problem: 'Add a start time too.', at: 's-start' };
    if (end && end === start) return { problem: 'The start and end times are the same.', at: 's-end' };
    const s = cleaned('stops', { id: item.id ?? newId(), title: title.trim(), cat, date, start, end, place: spot.place.trim(), lat: spot.lat, lng: spot.lng, km: spot.km, cost, booked, notes: notes.trim() });
    return { write: () => store.put('stops', s), done: () => usePlanner.setState(p => p.ui.tab === 'plan' ? { ui: { ...p.ui, day: s.date, sel: s.id } } : {}) };
  };
  return <FormShell title={stay ? item.id ? 'Edit place to stay' : 'Add a place to stay' : item.id ? 'Edit activity' : 'New activity'} submit={item.id ? 'Save changes' : stay ? 'Add to plan' : 'Add activity'} save={save} remove={old && { label: stay ? 'Delete place' : 'Delete activity', run: () => void remove('stops', old, old.title) }}>
    <Field id="s-title" label={stay ? 'Name of the place' : 'What are you doing?'} value={title} maxLength={120} required placeholder={stay ? 'Condo near the beach' : 'Lunch by the river'} onChange={v => { setTitle(v); const c = auto && guessCat(v); if (c) setCat(c); }} />
    <DayChips S={S} name="date" legend="Day" days={item.date && !ds.includes(item.date) ? [item.date, ...ds] : ds} value={date} onChange={setDate} />
    <Times date={date} others={dayStops(S.stops, date).filter(x => x.id !== item.id)} start={start} end={end} onChange={(a, b) => { setStart(a); setEnd(b); }} />
    <CategoryChips value={cat} onChange={c => { setCat(c); setAuto(false); }} />
    <PlaceField prefix="s" label="Where" placeholder="Search, or describe where it is" value={spot} onChange={setSpot} near={near} />
    <PesoField id="s-cost" label="Planned cost for the whole group" value={cost} onChange={setCost} />
    <p className="under" id="s-each">{n > 0 && +cost > 0 && `${cash(Math.round(+cost / n * 100) / 100)} each for ${plural(n, 'person', 'people')}`}</p>
    <Toggle id="s-booked" label="Already booked" checked={booked} onChange={setBooked} />
    <NotesField id="s-notes" value={notes} onChange={setNotes} maxLength={2000} placeholder="Booking code, what to bring" />
  </FormShell>;
}

/** When it starts and ends, with the day's free time to choose from and a word when something else is on. */
function Times({ date, others, start, end, onChange }: { date: string; others: Stop[]; start: string; end: string; onChange: (start: string, end: string) => void }) {
  const slots = others.some(s => s.start) ? freeSlots(others) : [], lasts = start && end ? span({ start, end })[1] - mins(start) : 0;
  const hit = start ? others.filter(s => s.start && clashes([{ id: 'this', start, end }, s]).size) : [], late = lasts > 0 && mins(start) + lasts > 1440;
  // Moving the start keeps the length, so the end never has to be worked out again.
  const begin = (v: string) => onChange(v, v && lasts ? toClock(mins(v) + lasts) : end);
  const last = (m: number) => { const from = start || toClock(slots.find(([a, b]) => b - a >= m)?.[0] ?? 540); onChange(from, toClock(mins(from) + m)); };
  return <div className="times">
    <div className="pair"><Field id="s-start" label="Starts" type="time" value={start} onChange={begin} /><Field id="s-end" label="Ends" type="time" value={end} onChange={v => onChange(start, v)} /></div>
    <div className="chips quick" role="group" aria-label="Set how long">{[30, 60, 120, 180].map(m => <button type="button" key={m} aria-pressed={lasts === m} onClick={() => last(m)}>{length(m)}</button>)}<button type="button" aria-pressed={!start && !end} onClick={() => onChange('', '')}>Any time</button></div>
    {slots.length > 0 && <div className="free"><span id="freelabel">Free on {short(date)}</span><div className="chips quick" role="group" aria-labelledby="freelabel">{slots.map(([a, b]) => <button type="button" key={a} onClick={() => onChange(toClock(a), toClock(a + Math.min(lasts || 60, b - a)))}>{hours(toClock(a), toClock(b))}</button>)}</div></div>}
    <p className="under warn" id="s-when" role="status">{hit.length > 0 ? `Overlaps ${hit[0].title}, ${hit[0].end ? hours(hit[0].start, hit[0].end) : clock(hit[0].start)}.` : late ? 'This ends the next day. Check AM and PM if that is not what you meant.' : ''}</p>
  </div>;
}
