import { closeForm, openForm, planPlace, planStay, stayNear, toggleSaved } from '@/lib/actions';
import { short } from '@/lib/dates';
import { cash } from '@/lib/money';
import { directionsUrl, dist, hasPin, km } from '@/lib/places';
import { isOpen, usePlanner } from '@/lib/planner';
import { SPOTS } from '@/lib/region';
import { checkOut, findHome, lastPin, placeText, savedIds, stayQuery, stayTotal, units } from '@/lib/selectors';
import { areaRate, links, middle, rate, type Lodging } from '@/lib/stays';
import { CHECKED, SIZES, SOURCES } from '@/lib/stays-data';
import { plural } from '@/lib/text';
import type { OpenTrip, Place, Spot, StayQuery } from '@/lib/types';
import { Home, Icon, Mine, Sticker } from '../art';
import { DialogTop, ErrorLine } from './FormShell';

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="small" href={href} target="_blank" rel="noopener">{children}<Icon name="external-link" size={16} /></a>;

/** A place to stay, with what it costs this group. */
export function HomeCard({ id }: { id: string }) {
  const S = usePlanner(s => s.S), chosen = usePlanner(s => s.ui.stay); if (!isOpen(S)) return null;
  const b = findHome(S, id), q = stayQuery(S, chosen); if (!b) return null;
  return <HomeDetails S={S} b={b} q={q} />;
}
function HomeDetails({ S, b, q }: { S: OpenTrip; b: Lodging; q: StayQuery }) {
  const at = hasPin(b) ? b : q, r = rate(b, q.size, at), mid = middle(r), area = areaRate(at, q.size), n = b.own ? 1 : units(q), all = stayTotal({ ...b, ...r }, q), saved = savedIds(S).has(b.id);
  const search = b.own ? placeText(q) : `${b.name}, ${b.area}`, live = links(search, q.in, checkOut(q), q.guests), stop = lastPin(S, q.in);
  const near = SPOTS.filter(p => !stop || km(stop, { lat: p[2], lng: p[3] }) > .3).map(p => ({ name: p[0], k: p[4], away: km(at, { lat: p[2], lng: p[3] }) })).sort((x, y) => x.away - y.away).slice(0, 3);
  const verdict = b.own ? (b.price ? '' : `No price was added, so this is what people usually pay around ${area.name}. `) : `${mid < area.lo ? 'Lower than usual' : mid > area.hi ? 'Higher than usual' : 'In the usual range'} around ${area.name}. `;
  const onMap = b.own && hasPin(b) ? `${b.lat},${b.lng}` : `${b.name}, ${b.area}`;
  return <form noValidate onSubmit={e => { e.preventDefault(); void planStay(b.id); }}>
    <div className="bigpic"><div className="arch"><Home id={b.id} kind={b.kind} /></div><button type="button" className="round" aria-label="Close" onClick={() => closeForm()}><Icon name="x" /></button></div>
    <div><h2 id="dlgtitle">{b.name}</h2><p className="under">{b.area}{b.perks && `. ${b.perks}.`}</p></div>
    <dl className="sum">
      <div><dt>{r.lo === r.hi ? cash(r.lo) : `${cash(r.lo)} to ${cash(r.hi)}`} a night{!b.price && `, ${SIZES[q.size][0].toLowerCase()}`}</dt><dd>{b.price ? 'Your price' : 'Estimate'}</dd></div>
      <div><dt>{plural(q.nights, 'night')}{n > 1 && `, ${n} units`}, at about {cash(mid)}</dt><dd>{cash(all)}</dd></div>
      <div className="big"><dt>Each, for {plural(q.guests, 'guest')}</dt><dd>{cash(Math.round(all / q.guests))}</dd></div>
    </dl>
    <p className="under">{verdict}Cleaning and service fees can add to this.{!!b.km && ` Its spot on the map is an estimate, within about ${dist(b.km)}.`}</p>
    <ul className="nearby">
      {stop && <li><Icon name="map-pin" size={18} /><span>{stop.title}, your last stop on {short(q.in)}</span><b>{km(at, stop).toFixed(1)} km</b></li>}
      {near.map(p => <li key={p.name}>{p.k ? <Sticker name={p.k} size={28} /> : <Icon name="map-pin" size={18} />}<span>{p.name}</span><b>{p.away.toFixed(1)} km</b></li>)}
    </ul>
    <div className="live">{b.own ? b.url && <Out href={b.url}>Open the listing</Out> : <><Out href={live.airbnb}>Airbnb</Out><Out href={live.booking}>Booking.com</Out></>}<Out href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(onMap)}`}>Google Maps</Out></div>
    {b.src && <p className="fine">Price seen on {b.src.map((k, i) => <span key={k}>{i > 0 && ' and '}<a href={SOURCES[k][1]} target="_blank" rel="noopener">{SOURCES[k][0]}</a></span>)} in {CHECKED}, then scaled to your unit size. The picture is a drawing, and the pin marks the street or barangay.</p>}
    <ErrorLine>{null}</ErrorLine>
    <footer>{b.own ? <button type="button" onClick={() => openForm({ kind: 'found', item: S.stays.find(s => s.id === b.id) ?? {} })}>Edit</button> : <button type="button" aria-pressed={saved} onClick={e => toggleSaved(b.id, e.currentTarget)}>{saved ? 'Saved' : 'Save'}</button>}<button className="go">Add to plan</button></footer>
  </form>;
}

/** A landmark from the map, or one of the group's own places. */
export function SpotCard({ place: p, spot }: { place: Place; spot?: Spot }) {
  const where = [p.area, spot && (spot.km ? `Estimated, within about ${dist(spot.km)}.` : 'Pinned by the group.')].filter(Boolean).join('. ');
  return <form noValidate onSubmit={e => { e.preventDefault(); planPlace(p); }}>
    <DialogTop title={p.name} />
    <div className="spotart">{spot ? <Mine size={168} /> : <Sticker name={p.k} size={168} />}</div><p className="under center">{where}</p>
    {spot?.notes && <p className="middle">{spot.notes}</p>}
    {spot && <div className="live middle"><button type="button" className="small" onClick={() => openForm({ kind: 'place', item: spot })}><Icon name="pencil" size={17} />Edit</button><a className="small" href={directionsUrl([spot])} target="_blank" rel="noopener"><Icon name="navigation" size={17} />Open in Maps</a>{spot.url && <Out href={spot.url}>Source</Out>}</div>}
    <footer><button type="button" onClick={() => stayNear(p)}>Stays nearby</button><button className="go">Add to plan</button></footer>
  </form>;
}
