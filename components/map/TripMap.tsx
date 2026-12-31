import { useEffect, useRef } from 'react';
import { choose, hover, notify, openForm, openSpot, pick } from '@/lib/actions';
import { covered } from '@/lib/panel';
import { dayStops } from '@/lib/plan';
import { isOpen, mapHandle, usePlanner } from '@/lib/planner';
import { dayColor, days, resolve, stayQuery, stayResults } from '@/lib/selectors';
import { middle } from '@/lib/stays';
import type { OpenTrip } from '@/lib/types';
import { priceTag } from '../tabs/Stays';
import { tripMap, type DayGroup, type TripMapApi } from './leafletMap';

const byDay = (S: OpenTrip, active: (d: string) => boolean): DayGroup[] => days(S).map(d => ({ color: dayColor(S, d), active: active(d), stops: dayStops(S.stops, d).map(({ id, title, lat, lng, km }) => ({ id, title, lat, lng, km })) }));

/** The map behind the panel. Leaflet owns everything inside the element; this only tells it what to show. */
export function TripMap() {
  const el = useRef<HTMLDivElement>(null), api = useRef<TripMapApi | null>(null), had = useRef<'none' | 'empty' | 'trip'>('none');
  const S = usePlanner(s => s.S), raw = usePlanner(s => s.ui), lit = usePlanner(s => s.hover);
  useEffect(() => {
    const map = tripMap(el.current!, {
      room: covered, onPick: pick, onOwn: openSpot, onHome: id => openForm({ kind: 'home', id }), onHover: id => hover(id, 'map'),
      onSpot: p => { if (isOpen(usePlanner.getState().S)) openForm({ kind: 'spot', place: p }); else choose(p); },
    });
    api.current = mapHandle.current = map; had.current = 'none';
    map.ready.catch(() => { if (mapHandle.current === map) notify('The map could not load. Reload the page to try again.'); });
    return () => { api.current = mapHandle.current = null; map.destroy(); };
  }, []);
  useEffect(() => {
    const map = api.current; if (!map || !S) return;
    const before = had.current; had.current = S.trip ? 'trip' : 'empty';
    map.own(S.trip ? S.spots : []);
    if (!isOpen(S)) { if (before !== 'empty') map.visit(null); return; }
    const ui = resolve(S, raw);
    if (ui.tab === 'stays') {
      const q = stayQuery(S, ui.stay), r = stayResults(S, q);
      map.stays(q, r.reach, r.list.map(b => ({ id: b.id, name: b.name, tag: priceTag(middle(b)), saved: r.saved.has(b.id), lat: b.lat, lng: b.lng })), byDay(S, () => false), q.kind === 'saved');
    } else if (ui.tab === 'plan' || before !== 'trip') {
      // Other tabs leave the map as it was; it is mostly covered there.
      const all = ui.tab !== 'plan' || ui.day === 'all';
      map.show(byDay(S, d => all || d === ui.day), all ? '' : ui.sel, S.trip);
    }
  }, [S, raw]);
  useEffect(() => { api.current?.mark(lit.on === 'list' ? lit.id : '', 'hover'); }, [lit]);
  return <div id="map" ref={el} aria-label="Map of the trip" />;
}
