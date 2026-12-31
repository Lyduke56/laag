import { filterStays, hover, openForm, setStay, toggleSaved, toggleVote, widenStays } from '@/lib/actions';
import { daysBetween, short, weekday } from '@/lib/dates';
import type { IconName } from '@/lib/icons';
import { cash, likes } from '@/lib/money';
import { km, town } from '@/lib/places';
import { usePlanner } from '@/lib/planner';
import { checkOut, dayColor, days, lastPin, placeText, savedStay, stayQuery, stayResults, stayTotal, units } from '@/lib/selectors';
import { FILTERS, links, sinulog, type Found } from '@/lib/stays';
import { CHECKED, SIZES } from '@/lib/stays-data';
import { plural } from '@/lib/text';
import type { OpenTrip, StayFilter, StayQuery } from '@/lib/types';
import { Avatar, Home, Icon, Sticker, vars } from '../art';
import type { TabProps } from '../Sheet';

const FILTER_ICON: Record<StayFilter, IconName> = { all: 'search', tower: 'building-2', beach: 'palmtree', house: 'house', cheap: 'coins', air: 'plane', saved: 'heart' };
const addFound = () => openForm({ kind: 'found', item: {} });

export function Stays({ S, ui }: TabProps) {
  const q = stayQuery(S, ui.stay), { saved, area, next, reach, inside, list } = stayResults(S, q), onlySaved = q.kind === 'saved';
  const count = onlySaved ? 'Saved by the group' : list.length ? reach > q.radius ? `Nearest places, within ${reach} km` : `${plural(list.length, 'place')} within ${reach} km` : inside ? 'None of that kind here' : `No known building within ${q.radius} km`;
  return <>
    <button type="button" className="pill" data-key="pill" onClick={() => openForm({ kind: 'where' })}><span><strong>{q.name}</strong><small>{short(q.in)} to {short(checkOut(q))}, {plural(q.guests, 'guest')}, {SIZES[q.size][0].toLowerCase()}</small></span><i>Change</i></button>
    <NearPlan S={S} q={q} />
    <div className="kinds" data-key="kinds" role="group" aria-label="Kind of place">{FILTERS.map(([k, name]) => <button type="button" key={k} aria-pressed={q.kind === k} onClick={() => filterStays(k)}><Icon name={FILTER_ICON[k]} size={23} /><span>{name}{k === 'saved' && saved.size ? ` (${saved.size})` : ''}</span></button>)}</div>
    {!onlySaved && <UsualPrice q={q} area={area} />}
    <div className="bar" data-key="count"><h3>{count}</h3><button type="button" className="small" onClick={addFound}><Icon name="plus" size={17} />Add your own</button></div>
    {list.length ? <>
      <div className="cards">{list.map(b => <Card key={b.id} S={S} b={b} q={q} saved={saved.has(b.id)} />)}</div>
      <p className="fine" data-key="fine">Pictures are drawings, not photos. Prices are estimates from public pages read in {CHECKED}, and pins mark the street or barangay. Check the live price before you book.</p>
    </> : <div className="nothing" data-key="none"><Sticker name={onlySaved ? 'beach' : 'tarsier'} size={96} />
      <p>{onlySaved ? 'Tap the heart on a place to save it here, then vote on it together.' : 'Nothing is listed here, but the usual price above still holds. If you know a place, add it with whatever you know: its spot and price are estimated for you.'}</p>
      {!onlySaved && <div className="live middle"><button type="button" className="go" onClick={addFound}>Add a place</button>{next && <button type="button" className="small" onClick={widenStays}>Nearest listed, {Math.round(next.away)} km away</button>}</div>}
    </div>}
  </>;
}

/** Where the group ends up each night, as places to search around. */
function NearPlan({ S, q }: { S: OpenTrip; q: StayQuery }) {
  const spots = new Map(days(S).slice(0, -1).flatMap(d => { const p = lastPin(S, d); return p ? [[`${p.lat.toFixed(2)},${p.lng.toFixed(2)}`, { d, p }] as const] : []; }));
  if (!spots.size) return null;
  return <div className="todo" data-key="from" role="group" aria-label="Search near your plan">{[...spots.values()].map(({ d, p }) => <button type="button" key={d} style={vars({ c: dayColor(S, d) })} aria-pressed={km(p, q) < .3}
    onClick={() => setStay({ in: d, name: p.place || p.title, area: '', lat: p.lat, lng: p.lng, nights: Math.max(1, Math.min(q.nights, daysBetween(d, S.trip.end))) })}><i className="dotc" />{weekday(d)} night, {town(p) || p.title}</button>)}</div>;
}
function UsualPrice({ q, area }: { q: StayQuery; area: ReturnType<typeof stayResults>['area'] }) {
  const size = SIZES[q.size][0].toLowerCase(), n = units(q), live = links(placeText(q), q.in, checkOut(q), q.guests), metro = km(q, { lat: 10.31, lng: 123.92 }) < 18;
  return <section className="guess" data-key="guess"><h2>{cash(area.lo)} to {cash(area.hi)} a night</h2><p>What {q.size > 1 ? `${size} usually cost` : `a ${size} usually costs`} around {area.name}.{n > 1 && ` You would need ${n} for ${q.guests} people.`}</p>
    <div className="scale" aria-hidden><i style={{ left: `${(area.mid - area.lo) / (area.hi - area.lo) * 100}%` }} /></div><p className="ends" aria-hidden><span>Lower</span><span>Most pay about {cash(area.mid)}</span><span>Higher</span></p>
    {metro && sinulog(q.in, q.nights) && <p className="warn"><Icon name="triangle-alert" size={17} />These dates touch Sinulog weekend. Cebu City fills up and prices climb, so book early.</p>}
    <div className="live"><a className="small" href={live.airbnb} target="_blank" rel="noopener">Live on Airbnb<Icon name="external-link" size={16} /></a><a className="small" href={live.booking} target="_blank" rel="noopener">Live on Booking.com<Icon name="external-link" size={16} /></a></div></section>;
}
function Card({ S, b, q, saved }: { S: OpenTrip; b: Found; q: StayQuery; saved: boolean }) {
  const mine = savedStay(S, b.id), lit = usePlanner(p => p.hover.on === 'map' && p.hover.id === b.id), n = mine ? likes(mine, S.people).length : 0;
  const note = b.own ? `Added by the group${b.km ? ', spot estimated' : ''}` : b.perks;
  return <article className={`card${lit ? ' hover' : ''}`} data-key={`r-${b.id}`} onPointerEnter={() => hover(b.id, 'list')} onPointerLeave={() => hover('', 'list')}>
    <button type="button" className="open" onClick={() => openForm({ kind: 'home', id: b.id })}><span className="pic"><Home id={b.id} kind={b.kind} /></span>
      <strong>{b.name}</strong><small>{b.away < 1 ? 'Under 1 km' : `${b.away.toFixed(b.away < 10 ? 1 : 0)} km`} away{b.area && `, ${b.area}`}</small>{note && <em>{note}</em>}
      <span className="price"><b>{b.lo === b.hi ? cash(b.lo) : `${cash(b.lo)} to ${cash(b.hi)}`}</b> a night</span><small>About {cash(Math.round(stayTotal(b, q) / q.guests))} each for {plural(q.nights, 'night')}</small></button>
    <button type="button" className="heart" aria-pressed={saved} aria-label={`${saved ? 'Remove' : 'Save'} ${b.name}`} onClick={e => toggleSaved(b.id, e.currentTarget)}><Icon name="heart" size={22} /></button>
    {mine && S.people.length > 0 && <div className="votes" role="group" aria-label={`Who likes ${b.name}`}>{S.people.map(p => <button type="button" key={p.id} aria-pressed={mine.votes.includes(p.id)} aria-label={`${p.name} likes it`} onClick={e => toggleVote(mine.id, p.id, e.currentTarget)}><Avatar S={S} id={p.id} /></button>)}<small>{n ? `${n} of ${S.people.length} like it` : 'Tap to vote'}</small></div>}
  </article>;
}
/** "₱1.2k", for the map's price tags. */
export const priceTag = (n: number) => n >= 10000 ? `₱${Math.round(n / 1000)}k` : n >= 1000 ? `₱${(n / 1000).toFixed(1).replace('.0', '')}k` : `₱${n}`;
