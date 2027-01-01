import { openForm, planPlace, stayAt } from '@/lib/actions';
import { directionsUrl, dist } from '@/lib/places';
import { isOpen, usePlanner } from '@/lib/planner';
import { sleeps } from '@/lib/selectors';
import type { Place, Spot } from '@/lib/types';
import { Icon, Mine, Sticker } from '../art';
import { DialogTop } from './FormShell';

const Out = ({ href, children }: { href: string; children: React.ReactNode }) => <a className="small" href={href} target="_blank" rel="noopener">{children}<Icon name="external-link" size={16} /></a>;

/** A landmark from the map, or one of the group's own places. */
export function SpotCard({ place: p, spot }: { place: Place; spot?: Spot }) {
  const here = usePlanner(s => isOpen(s.S) && !!spot && sleeps(s.S).some(x => x.spot?.id === spot.id || x.name === spot.name));
  const where = [p.area, spot && (spot.km ? `Estimated, within about ${dist(spot.km)}.` : 'Pinned by the group.')].filter(Boolean).join('. ');
  return <form noValidate onSubmit={e => { e.preventDefault(); planPlace(p); }}>
    <DialogTop title={p.name} />
    <div className="spotart">{spot || !p.k ? <Mine size={168} /> : <Sticker name={p.k} size={168} />}</div><p className="under center">{where}</p>
    {spot?.notes && <p className="middle">{spot.notes}</p>}
    {spot && <div className="live middle"><button type="button" className="small" onClick={() => openForm({ kind: 'place', item: spot })}><Icon name="pencil" size={17} />Edit</button><a className="small" href={directionsUrl([spot])} target="_blank" rel="noopener"><Icon name="navigation" size={17} />Open in Maps</a>{spot.url && <Out href={spot.url}>Source</Out>}</div>}
    <footer>{spot && !here && <button type="button" onClick={() => void stayAt(spot)}>We&apos;re staying here</button>}<button className="go">Add to plan</button></footer>
  </form>;
}
