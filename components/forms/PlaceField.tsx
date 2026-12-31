import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { inRegion, nameAt } from '@/lib/geo';
import { dist, hasPin, parseLocation } from '@/lib/places';
import type { MaybePoint, Point } from '@/lib/types';
import { miniMap, type MiniMap } from '../map/miniMap';
import { PlaceSearch } from './PlaceSearch';

/** A place as typed, and its pin. `km` is how far off the pin may be; 0 when a person placed it. */
export type Pinned = MaybePoint & { place: string; km: number; src: string };
export const pinnedFrom = (s: Partial<Pinned>): Pinned => ({ place: s.place ?? '', lat: s.lat ?? null, lng: s.lng ?? null, km: s.km ?? 0, src: s.src ?? '' });
export type PlaceFieldHandle = { fill: (p: Point & { place: string; km: number }) => void };

type Props = {
  /** Prefix for the ids of the inputs. */
  prefix: string; label: string; placeholder: string; value: Pinned; onChange: (change: (was: Pinned) => Pinned) => void;
  near?: Partial<MaybePoint> | null; about?: string;
  /** The pin always goes to the best match, for searching rather than naming. */
  searching?: boolean;
  /** What goes in the field when an answer is picked. */
  nameOf?: (p: { name: string; area: string }) => string;
  ref?: Ref<PlaceFieldHandle>;
};
const fullName = (p: { name: string; area: string }) => [p.name, p.area].filter(Boolean).join(', ').slice(0, 160);

/** A place input over a small map. The pin follows the words until someone picks an answer or taps the map. */
export function PlaceField({ prefix, label, placeholder, value, onChange, near, about, searching = false, nameOf = fullName, ref }: Props) {
  const el = useRef<HTMLDivElement>(null), map = useRef<MiniMap | null>(null), soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [hint, setHint] = useState('Describe it above, or tap the map to drop a pin');
  // `typed`: the words are someone's own, so tapping the map keeps them. `follow`: the pin still goes where they point.
  const typed = useRef(!!value.place && !searching), follow = useRef(searching || !hasPin(value) || (value.km > 0 && !value.src));
  const setPlace = (place: string) => onChange(v => ({ ...v, place }));

  const move = async (p: Point, { zoom, km = 0, src = '' }: { zoom?: number; km?: number; src?: string } = {}) => {
    const m = map.current; if (!m) return false;
    const ok = await inRegion(p.lat, p.lng).catch(() => true); if (map.current !== m) return false;
    if (!ok) { setHint('That spot is outside Cebu and Bohol.'); return false; }
    const at = { lat: +p.lat.toFixed(5), lng: +p.lng.toFixed(5) }, off = km > .06 ? +km.toFixed(2) : 0;
    m.show(at, off, zoom); onChange(v => ({ ...v, ...at, km: off, src }));
    setHint(off ? `Within ${dist(off)}. Tap the map to correct it.` : 'Tap the map to fine-tune the pin'); return true;
  };
  const tap = async (p: Point) => {
    follow.current = false; clearTimeout(soon.current);
    if (!await move(p) || typed.current) return;
    const m = map.current, name = await nameAt(p.lat, p.lng).catch(() => ''); if (name && map.current === m) setPlace(name);
  };
  const live = useRef({ move, tap }); useEffect(() => { live.current = { move, tap }; });
  const start = useRef({ value, near });
  useEffect(() => {
    const { value: v, near: n } = start.current, m = map.current = miniMap(el.current!, v, n, p => void live.current.tap(p));
    if (hasPin(v)) void live.current.move(v, { km: v.km, src: v.src });
    return () => { clearTimeout(soon.current); map.current = null; m.destroy(); };
  }, []);
  useImperativeHandle(ref, () => ({ fill(p) { setPlace(p.place); void move(p, { zoom: 13, km: p.km }); } }));

  /** Pasted coordinates and map links set the pin directly. */
  const raw = async (v: string) => {
    typed.current = !!v && !searching; clearTimeout(soon.current); const at = parseLocation(v);
    if (at) { follow.current = searching; if (await move(at, { zoom: 13.5 })) { const name = at.name || await nameAt(at.lat, at.lng).catch(() => '') || 'Pinned spot'; onChange(was => was.place === v ? { ...was, place: name } : was); } return true; }
    if (/^https?:/.test(v)) { setHint('That link has no coordinates in it. Open it and copy the full address, or describe the place.'); return true; }
    return false;
  };
  const id = `${prefix}-place`;
  return <>
    <div className="f where"><label htmlFor={id}>{label}</label><div className="find">
      <PlaceSearch id={id} value={value.place} maxLength={1000} placeholder={placeholder} near={near} about={about} onText={setPlace} onRaw={raw}
        onPick={p => { typed.current = !searching; follow.current = searching; clearTimeout(soon.current); void move(p, { zoom: 13, km: p.km, src: p.url }); if (!p.est) setPlace(nameOf(p)); }}
        onGuess={(hit, guess) => { clearTimeout(soon.current); const p = hit ? searching && hit : guess; if (follow.current && p) soon.current = setTimeout(() => void live.current.move(p, { zoom: 13, km: p.km }), 450); }} />
    </div></div>
    <div className="mini"><div id="minimap" ref={el} /><p id="placehint">{hint}</p></div>
    <input type="hidden" id={`${prefix}-lat`} value={value.lat ?? ''} readOnly /><input type="hidden" id={`${prefix}-km`} value={value.km} readOnly />
  </>;
}
