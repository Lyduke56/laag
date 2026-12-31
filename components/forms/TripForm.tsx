import { useState } from 'react';
import { cleaned, newId } from '@/lib/actions';
import { cleanTrip } from '@/lib/clean';
import { addDays, daysBetween, iso, MAX_DAYS, monthName, short, today } from '@/lib/dates';
import { usePlanner } from '@/lib/planner';
import { plural } from '@/lib/text';
import type { Trip } from '@/lib/types';
import { Icon, vars } from '../art';
import { MonthGrid } from '../MonthGrid';
import { amountText, Field, PesoField, Toggle } from './fields';
import { FormShell, type Outcome } from './FormShell';

export function TripForm({ item }: { item: Partial<Trip> }) {
  const S = usePlanner(s => s.S)!, store = usePlanner(s => s.store)!;
  const [name, setName] = useState(item.name ?? ''), [range, setRange] = useState({ start: item.start ?? '', end: item.end ?? '' }), [budget, setBudget] = useState(amountText(item.budget));
  const [shift, setShift] = useState(true), [names, setNames] = useState<string[]>([]), [one, setOne] = useState('');
  const save = (): Outcome => {
    const { start } = range, end = range.end || start;
    if (!start) return { problem: 'Pick your dates on the calendar.' };
    if (daysBetween(start, end) >= MAX_DAYS) return { problem: `Trips can be up to ${MAX_DAYS} days long.` };
    const trip = cleanTrip({ ...item, name, start, end, budget }); if (!trip) return { problem: 'Pick your dates again.' };
    const by = S.trip && shift ? daysBetween(S.trip.start, trip.start) : 0, coming = S.people.length ? [] : [...new Set([...names, one.trim()].filter(Boolean))].map(n => cleaned('people', { id: newId(), name: n }));
    return {
      write: () => store.update(s => ({ ...s, trip, people: [...s.people, ...coming], stops: by ? s.stops.map(x => ({ ...x, date: addDays(x.date, by) })) : s.stops })),
      done: () => { if (!S.trip) usePlanner.setState(p => ({ ui: { ...p.ui, day: '' } })); else if (by) usePlanner.setState(p => ({ ui: { ...p.ui, day: 'all' } })); },
    };
  };
  return <FormShell title={S.trip ? 'Trip details' : 'New trip'} submit={S.trip ? 'Save trip' : 'Create trip'} save={save}>
    <Field id="t-name" label="Trip name" value={name} onChange={setName} maxLength={80} required placeholder="Summer trip" />
    <div className="f"><span id="rangelabel">Dates</span><DateRange {...range} onChange={setRange} /></div>
    {S.stops.length > 0 && <Toggle id="t-shift" label="If the first day changes, move all activities with it" checked={shift} onChange={setShift} />}
    <PesoField id="t-budget" label="Group budget" value={budget} onChange={setBudget} />
    {!S.people.length && <Names names={names} onNames={setNames} text={one} onText={setOne} />}
  </FormShell>;
}

type Range = { start: string; end: string };
/** Tap the first day, then the last. */
function DateRange({ start: a, end: b, onChange }: Range & { onChange: (r: Range) => void }) {
  const [ym, setYm] = useState((a || today()).slice(0, 7)), last = b || a;
  const turn = (by: number) => { const [y, m] = ym.split('-').map(Number); setYm(iso(new Date(y, m - 1 + by, 1)).slice(0, 7)); };
  const pick = (d: string) => onChange(!a || b || d < a ? { start: d, end: '' } : { start: a, end: d });
  return <div id="range" role="group" aria-labelledby="rangelabel">
    <div className="rtop"><button type="button" className="round" aria-label="Previous month" onClick={() => turn(-1)}><Icon name="chevron-left" /></button><strong>{monthName(ym)}</strong><button type="button" className="round" aria-label="Next month" onClick={() => turn(1)}><Icon name="chevron-right" /></button></div>
    <MonthGrid ym={ym} day={d => { const on = !!a && d >= a && d <= last; return { className: [on && 'in', d === a && 'a', d === last && 'b', d === today() && 'now'].filter(Boolean).join(' '), 'aria-pressed': on, onClick: () => pick(d) }; }} />
    <p className="under" aria-live="polite">{a && b ? `${short(a)} to ${short(b)}, ${plural(daysBetween(a, b) + 1, 'day')}` : a ? 'Now tap the last day' : 'Tap the first day'}</p>
  </div>;
}
function Names({ names, onNames, text, onText }: { names: string[]; onNames: (n: string[]) => void; text: string; onText: (t: string) => void }) {
  const add = () => { const v = text.replace(/,/g, ' ').trim(); document.getElementById('t-one')?.focus(); if (!v) return; onNames([...new Set([...names, v])]); onText(''); };
  return <div className="f"><label htmlFor="t-one">Who is coming?</label>
    <div className="names" id="names">{names.map((n, i) => <span className="tagname" key={n} style={vars({ c: `var(--d${i % 7 + 1})` })}>{n}<button type="button" aria-label={`Remove ${n}`} onClick={() => onNames(names.filter(x => x !== n))}><Icon name="x" size={15} /></button></span>)}</div>
    <div className="join"><input id="t-one" value={text} maxLength={40} placeholder="Name" autoComplete="off" enterKeyHint="done" onChange={e => onText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }} /><button type="button" onClick={add}>Add</button></div></div>;
}
