import { checkInTo, newStop, openForm, remove, stayAt, toggleBooked, type Sleepable } from '@/lib/actions';
import { clock, daysBetween, fmt } from '@/lib/dates';
import { cash } from '@/lib/money';
import { directionsUrl } from '@/lib/places';
import { homeKind } from '@/lib/plan';
import { openNights, sleeps, type Sleep } from '@/lib/selectors';
import { plural } from '@/lib/text';
import type { OpenTrip, Spot } from '@/lib/types';
import { Home, Icon, Mine, Sticker } from '../art';
import type { TabProps } from '../Sheet';

const day = (d: string) => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });
const addStay = (S: OpenTrip) => newStop({ cat: 'stay', start: '14:00', date: openNights(S)[0] ?? S.trip.start });

/** Where the group sleeps: the places to stay in the plan, or the location they already added. */
export function Stays({ S }: TabProps) {
  const list = sleeps(S), nights = openNights(S), used = (s: Spot) => list.some(x => x.spot?.id === s.id || x.name === s.name), spots = nights.length ? S.spots.filter(s => !used(s)) : [];
  return <>
    {list.map(s => <Stay key={s.stop?.id ?? s.spot?.id} S={S} s={s} />)}
    {!list.length && !spots.length && <div className="nothing" data-key="none"><Sticker name="beach" size={96} /><p>No place to stay yet. Add the condo, house or resort you booked, and it shows here with its dates, cost and directions.</p></div>}
    {nights.length > 0 && (list.length > 0 || spots.length > 0) && <section className="sect first" data-key="open"><h3>{list.length ? `No place yet for ${plural(nights.length, 'night')}` : 'Where are you staying?'}</h3>
      {spots.length > 0 && <ul className="rows">{spots.map(s => <Option key={s.id} s={s} icon={<Mine size={38} />} />)}</ul>}</section>}
    <button type="button" className="addrow" data-key="add" onClick={() => addStay(S)}><Icon name="plus" size={18} />{list.length ? 'Add another place to stay' : 'Add a place to stay'}</button>
    {S.stays.length > 0 && <section className="sect" data-key="saved"><h3>Saved earlier</h3><ul className="rows">{S.stays.map(s => <Option key={s.id} s={s} note={s.price ? `${cash(s.price)} a night` : ''} onRemove={() => void remove('stays', s, s.name)} />)}</ul></section>}
  </>;
}

function Stay({ S, s }: { S: OpenTrip; s: Sleep }) {
  const nights = daysBetween(s.from, s.to), n = S.people.length, { stop, spot } = s, maps = directionsUrl([s]);
  return <article className="stay" data-key={`y-${stop?.id ?? spot?.id}`}>
    <div className="stayhead"><div className="arch"><Home id={s.name} kind={homeKind(s.name)} /></div><div><h2>{s.name}</h2>{s.place && s.place !== s.name && <p>{s.place}</p>}</div></div>
    <dl className="sum">
      <div><dt>Check in</dt><dd>{day(s.from)}{stop?.start && `, ${clock(stop.start)}`}</dd></div>
      <div><dt>Check out</dt><dd>{day(s.to)}</dd></div>
      <div><dt>{nights ? plural(nights, 'night') : 'Day use'}{n > 0 && `, ${plural(n, 'person', 'people')}`}</dt><dd>{stop?.cost ? cash(stop.cost) : 'No cost yet'}</dd></div>
      {!!stop?.cost && n > 1 && <div className="big"><dt>Each</dt><dd>{cash(Math.round(stop.cost / n))}</dd></div>}
    </dl>
    {stop?.notes && <p className="under">{stop.notes}</p>}
    <div className="acts">
      {stop ? <><button type="button" className={`small${stop.booked ? ' done' : ''}`} aria-pressed={stop.booked} onClick={e => toggleBooked(stop, e.currentTarget)}><Icon name="check" size={17} />{stop.booked ? 'Booked' : 'Mark booked'}</button>
        <button type="button" className="small" onClick={() => openForm({ kind: 'stop', item: stop })}><Icon name="pencil" size={17} />{stop.cost ? 'Edit' : 'Add cost'}</button></>
        : spot && <button type="button" className="small done" onClick={() => checkInTo(spot)}><Icon name="plus" size={17} />Add cost and check-in</button>}
      {maps && <a className="small" href={maps} target="_blank" rel="noopener"><Icon name="navigation" size={17} />Open in Maps</a>}
    </div>
    {!stop && <p className="fine">Taken from your locations. Add its cost and check-in time to put it in the plan and the budget.</p>}
  </article>;
}
/** Somewhere the group could choose, with one tap to say that they did. */
function Option({ s, icon, note, onRemove }: { s: Sleepable & { id: string }; icon?: React.ReactNode; note?: string; onRemove?: () => void }) {
  return <li className="settle" data-key={`o-${s.id}`}>{icon}<span className="txt"><strong>{s.name}</strong><small>{[s.place, note].filter(Boolean).join('. ')}</small></span>
    <button type="button" className="small" aria-label={`Stay at ${s.name}`} onClick={() => void stayAt(s)}>Stay here</button>{onRemove && <button type="button" className="round" aria-label={`Remove ${s.name}`} onClick={onRemove}><Icon name="x" size={18} /></button>}</li>;
}
