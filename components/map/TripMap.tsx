import { useEffect, useRef } from 'react';
import { choose, hover, notify, openForm, openSpot, pick } from '@/lib/actions';
import { covered } from '@/lib/panel';
import { dayStops } from '@/lib/plan';
import { hasPin } from '@/lib/places';
import { isOpen, mapHandle, usePlanner } from '@/lib/planner';
import { dayColor, days, frame, located, mapped, resolve, unmarked } from '@/lib/selectors';
import type { OpenTrip, Stop } from '@/lib/types';
import { tripMap, type DayGroup, type TripMapApi } from './leafletMap';

const byDay = (S: OpenTrip, active: (d: string) => boolean, without: Stop[] = []): DayGroup[] => days(S).map(d => ({ color: dayColor(S, d), active: active(d), stops: dayStops(S.stops, d).filter(s => !without.includes(s)).map(({ id, title, lat, lng, km }) => ({ id, title, lat, lng, km })) }));

/** The map behind the panel. Leaflet owns everything inside the element; this only tells it what to show. */
export function TripMap() {
  const el = useRef<HTMLDivElement>(null), api = useRef<TripMapApi | null>(null), had = useRef<'none' | 'empty' | 'trip'>('none');
  const S = usePlanner(s => s.S), raw = usePlanner(s => s.ui), lit = usePlanner(s => s.hover), landmarks = usePlanner(s => s.landmarks);
  useEffect(() => {
    const map = tripMap(el.current!, {
      room: covered, onPick: pick, onOwn: openSpot, onHover: id => hover(id, 'map'),
      onSpot: p => { if (isOpen(usePlanner.getState().S)) openForm({ kind: 'spot', place: p }); else choose(p); },
    });
    api.current = mapHandle.current = map; had.current = 'none';
    map.ready.catch(() => { if (mapHandle.current === map) notify('The map could not load. Reload the page to try again.'); });
    return () => { api.current = mapHandle.current = null; map.destroy(); };
  }, []);
  useEffect(() => {
    const map = api.current; if (!map || !S) return;
    const before = had.current; had.current = S.trip ? 'trip' : 'empty';
    if (isOpen(S)) { map.own(S.spots, unmarked(S)); map.landmarks(landmarks ?? !located(S), hasPin(S.trip) ? [S.trip] : []); } else { map.own([], null); map.landmarks(true); }
    if (!isOpen(S)) { if (before !== 'empty') map.visit(null); return; }
    const ui = resolve(S, raw);
    // Other tabs leave the map as it was; it is mostly covered there.
    if (ui.tab !== 'plan' && ui.tab !== 'stays' && before === 'trip') return;
    const stays = ui.tab === 'stays', all = ui.tab !== 'plan' || ui.day === 'all', about = mapped(S, ui), groups = byDay(S, d => !stays && (all || d === ui.day), stays ? about : []);
    if (stays) groups.push({ color: 'var(--brand)', active: true, stops: about });
    map.show(groups, all ? '' : ui.sel, frame(S, about));
  }, [S, raw, landmarks]);
  useEffect(() => { api.current?.mark(lit.on === 'list' ? lit.id : '', 'hover'); }, [lit]);
  return <div id="map" ref={el} aria-label="Map of the trip" />;
}
