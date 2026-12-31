import { useEffect, useState } from 'react';
import { choose, newTrip, openSample } from '@/lib/actions';
import { calm } from '@/lib/motion';
import { mapHandle, usePlanner } from '@/lib/planner';
import { TOUR } from '@/lib/region';
import type { Place } from '@/lib/types';
import { Sticker } from './art';
import { PlaceSearch } from './forms/PlaceSearch';

const PLACES = TOUR.map(([name, area, lat, lng, k]): Place => ({ name, area, lat, lng, k }));

/** The first screen: where to go. Until someone touches it, the map drifts between a few places. */
export function Hero() {
  const dest = usePlanner(s => s.dest), [text, setText] = useState(''), [near, stop] = useTour();
  const pickPlace = (p: Place) => { stop(); choose(p); };
  return <div className="hero" data-key="hero"><h1>Where are we going?</h1><p>Cebu and Bohol, planned together: the days, the map, the money and where to sleep.</p>
    <div className="find"><label htmlFor="find" className="sr">Search a beach, town or barangay</label>
      <PlaceSearch id="find" value={text} onText={setText} onFocus={stop} placeholder="Search a beach, town or barangay"
        onPick={p => { const q = p.est ? { ...p, name: p.by ?? p.name, area: '' } : p; setText(q.name); (document.activeElement as HTMLElement | null)?.blur(); pickPlace(q); }} /></div>
    <div className="tour" role="group" aria-label="Popular places">{PLACES.map((p, i) => <button type="button" key={p.name} className={near === i ? 'near' : undefined} aria-pressed={dest ? dest.name === p.name : undefined} onClick={() => { setText(''); pickPlace(p); }}><Sticker name={p.k} size={74} /><b>{p.name}</b></button>)}</div>
    <div className="cta"><button type="button" className="go" id="begin" onClick={newTrip}>{dest ? `Plan a trip to ${dest.name}` : 'Start planning'}</button><button type="button" className="plain" onClick={openSample}>See a sample trip</button></div></div>;
}
function useTour(): [near: number, stop: () => void] {
  const [on, setOn] = useState(!calm), [near, setNear] = useState(-1), stop = () => { setOn(false); setNear(-1); };
  useEffect(() => {
    if (!on) return; let i = -1;
    const step = () => { if (!mapHandle.current || usePlanner.getState().form || document.hidden) return; i = (i + 1) % PLACES.length; mapHandle.current.visit(PLACES[i]); setNear(i); };
    const timer = setInterval(step, 5200), end = () => { setOn(false); setNear(-1); }; addEventListener('pointerdown', end, { once: true });
    return () => { clearInterval(timer); removeEventListener('pointerdown', end); };
  }, [on]);
  return [near, stop];
}
