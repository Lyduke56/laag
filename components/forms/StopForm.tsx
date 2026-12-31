import { useState } from 'react';
import { cleaned, newId, remove } from '@/lib/actions';
import { length, mins, toClock } from '@/lib/dates';
import { cash } from '@/lib/money';
import { hasPin } from '@/lib/places';
import { guessCat } from '@/lib/plan';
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
  const [near] = useState(() => [...S.stops].reverse().find(hasPin) ?? S.trip), n = S.people.length;
  const save = (): Outcome => {
    if (end && !start) return { problem: 'Add a start time too.', at: 's-start' };
    if (end && end === start) return { problem: 'The start and end times are the same.', at: 's-end' };
    const s = cleaned('stops', { id: item.id ?? newId(), title: title.trim(), cat, date, start, end, place: spot.place.trim(), lat: spot.lat, lng: spot.lng, km: spot.km, cost, booked, notes: notes.trim() });
    return { write: () => store.put('stops', s), done: () => usePlanner.setState(p => p.ui.tab === 'plan' ? { ui: { ...p.ui, day: s.date, sel: s.id } } : {}) };
  };
  return <FormShell title={item.id ? 'Edit activity' : 'New activity'} submit={item.id ? 'Save changes' : 'Add activity'} save={save} remove={old && { label: 'Delete activity', run: () => void remove('stops', old, old.title) }}>
    <Field id="s-title" label="What are you doing?" value={title} maxLength={120} required placeholder="Lunch by the river" onChange={v => { setTitle(v); const c = auto && guessCat(v); if (c) setCat(c); }} />
    <CategoryChips value={cat} onChange={c => { setCat(c); setAuto(false); }} />
    <DayChips S={S} name="date" legend="Day" days={item.date && !ds.includes(item.date) ? [item.date, ...ds] : ds} value={date} onChange={setDate} />
    <div className="pair"><Field id="s-start" label="Starts" type="time" value={start} onChange={setStart} /><Field id="s-end" label="Ends" type="time" value={end} onChange={setEnd} /></div>
    <div className="chips quick" role="group" aria-label="Set how long">{[30, 60, 120, 180].map(m => <button type="button" key={m} onClick={() => { const from = start || '09:00'; setStart(from); setEnd(toClock(mins(from) + m)); }}>{length(m)}</button>)}</div>
    <PlaceField prefix="s" label="Where" placeholder="Search, or describe where it is" value={spot} onChange={setSpot} near={near} />
    <PesoField id="s-cost" label="Planned cost for the whole group" value={cost} onChange={setCost} />
    <p className="under" id="s-each">{n > 0 && +cost > 0 && `${cash(Math.round(+cost / n * 100) / 100)} each for ${plural(n, 'person', 'people')}`}</p>
    <Toggle id="s-booked" label="Already booked" checked={booked} onChange={setBooked} />
    <NotesField id="s-notes" value={notes} onChange={setNotes} maxLength={2000} placeholder="Booking code, what to bring" />
  </FormShell>;
}
