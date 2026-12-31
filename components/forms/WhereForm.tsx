import { useRef, useState } from 'react';
import { go, setStay } from '@/lib/actions';
import { weekday } from '@/lib/dates';
import { hasPin, town } from '@/lib/places';
import { current } from '@/lib/planner';
import { days, lastPin, placeText, stayQuery } from '@/lib/selectors';
import { sizeFor } from '@/lib/stays';
import { SIZES } from '@/lib/stays-data';
import { Chips, DayChips, Stepper } from './fields';
import { FormShell, type Outcome } from './FormShell';
import { PlaceField, pinnedFrom, type PlaceFieldHandle } from './PlaceField';

/** Where, when and for how many to look for a place to stay. */
export function WhereForm() {
  const [{ S, q }] = useState(() => { const { S, ui } = current(); return { S, q: stayQuery(S, ui.stay) }; }), field = useRef<PlaceFieldHandle>(null), ds = days(S);
  const [spot, setSpot] = useState(() => pinnedFrom({ place: placeText(q), lat: q.lat, lng: q.lng })), [date, setDate] = useState(q.in), [nights, setNights] = useState(q.nights), [guests, setGuests] = useState(q.guests);
  const [size, setSize] = useState(q.size), [radius, setRadius] = useState(q.radius), [auto, setAuto] = useState(true);
  const near = ds.flatMap(d => { const p = lastPin(S, d); return p ? [{ d, p }] : []; }).slice(0, 6);
  const save = (): Outcome => {
    if (!hasPin(spot)) return { problem: 'Pick a place from the list, or tap the map.', at: 'w-place' };
    const [name, ...rest] = spot.place.trim().split(/,\s*/);
    return { done: () => { setStay({ name: name || 'Pinned spot', area: rest.join(', '), lat: spot.lat, lng: spot.lng, in: date, nights, guests, size, radius }); go('stays'); const view = document.getElementById('view'); if (view) view.scrollTop = 0; } };
  };
  return <FormShell title="Find a place to stay" submit="Show places" save={save}>
    <PlaceField ref={field} prefix="w" label="Near where?" placeholder="Search, or describe where it is" value={spot} onChange={setSpot} near={[...S.stops].reverse().find(hasPin) ?? S.trip} searching />
    {near.length > 0 && <div className="chips quick" role="group" aria-label="From your plan">{near.map(({ d, p }) => <button type="button" key={d} onClick={() => field.current?.fill({ place: p.place || p.title, lat: p.lat, lng: p.lng, km: p.km })}>{weekday(d)}, {town(p) || p.title}</button>)}</div>}
    <DayChips S={S} name="in" legend="Check in" days={ds.includes(q.in) ? ds : [q.in, ...ds]} value={date} onChange={setDate} />
    <div className="steps"><Stepper id="w-nights" label="Nights" value={nights} min={1} max={30} onChange={setNights} /><Stepper id="w-guests" label="Guests" value={guests} min={1} max={40} onChange={n => { setGuests(n); if (auto) setSize(sizeFor(n || 1)); }} /></div>
    <Chips name="size" legend="Size" options={SIZES.map(([label], i) => ({ value: i, label }))} value={size} onChange={v => { setSize(v); setAuto(false); }} />
    <Chips name="radius" legend="How far away" options={[2, 5, 10, 25].map(r => ({ value: r, label: `${r} km` }))} value={radius} onChange={setRadius} />
  </FormShell>;
}
