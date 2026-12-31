import { useEffect, useRef, useState, type ReactNode } from 'react';
import { estimate } from '@/lib/estimate';
import { searchPlaces } from '@/lib/geo';
import type { Clue } from '@/lib/locate';
import { lookUp, trouble } from '@/lib/lookup';
import { calm } from '@/lib/motion';
import { dist } from '@/lib/places';
import { usePlanner } from '@/lib/planner';
import type { MaybePoint, Place } from '@/lib/types';
import { Icon, Mine, Sticker } from '../art';

type Props = {
  id: string; value: string; onText: (text: string) => void; placeholder: string; maxLength?: number; onFocus?: () => void;
  /** Someone chose an answer. `km` marks an estimate and `est` one made from the words alone. */
  onPick: (p: Place) => void;
  /** The best match while typing, before anyone picks. */
  onGuess?: (hit?: Place, guess?: Clue) => void;
  /** Handles pasted coordinates and links. True when there is nothing left to search for. */
  onRaw?: (text: string) => Promise<boolean>;
  near?: Partial<MaybePoint> | null;
  /** The name of the place, to help an online lookup. */
  about?: string;
};
type Results = { rows: Place[]; tail?: ReactNode; offer?: boolean };

const fromClue = (g: Clue): Place => ({ ...g, est: true, name: g.why, area: '', note: `Estimated from your words, within about ${dist(g.km)}` });
const mark = (p: Place) => p.own ? <Mine size={28} /> : p.k ? <Sticker name={p.k} size={28} /> : <Icon name={p.km ? 'circle-dashed' : 'map-pin'} size={p.km ? 22 : 18} />;

/** A place input with answers under it as you type, an estimate when nothing matches, and an online lookup on request. */
export function PlaceSearch({ id, value, onText, placeholder, maxLength, onFocus, onPick, onGuess, onRaw, near, about }: Props) {
  const [{ rows, tail, offer }, setResults] = useState<Results>({ rows: [] }), input = useRef<HTMLInputElement>(null), box = useRef<HTMLDivElement>(null);
  // Answers can arrive late or out of order. Only the latest question may show its answer.
  const turn = useRef(0), lookup = useRef<AbortController | null>(null);
  useEffect(() => () => { turn.current = -1; lookup.current?.abort(); }, []);
  const show = (r: Results) => {
    setResults(r);
    // Above the phone keyboard, so the answers can be seen while typing.
    if ((r.rows.length || r.tail || r.offer) && input.current?.closest('dialog') && matchMedia('(pointer:coarse)').matches) input.current.closest('.f')?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  };
  const type = async (v: string) => {
    onText(v); lookup.current?.abort(); const mine = ++turn.current, late = () => mine !== turn.current;
    if (onRaw && await onRaw(v)) { if (!late()) show({ rows: [] }); return; }
    if (late()) return;
    const spots = usePlanner.getState().S?.spots, length = v.trim().length;
    const found = await searchPlaces(v, near, spots).catch(() => []), guesses = found.length || length < 4 ? [] : await estimate(v, near).catch(() => []);
    if (late()) return; onGuess?.(found[0], guesses[0]);
    show({ rows: found.length ? found : guesses.map(fromClue), offer: length > 3, tail: !found.length && !guesses.length && length > 2 && <p>Nothing on the map matches that. Mention a landmark or barangay nearby and the spot is estimated, or look it up.</p> });
  };
  const look = async () => {
    const mine = ++turn.current, late = () => mine !== turn.current, ctl = lookup.current = new AbortController();
    show({ rows: [], tail: <p className="looking"><i /><span>Looking it up. This can take a moment.</span><button type="button" className="small" onClick={clear}>Stop</button></p> });
    try {
      const hits = await lookUp({ name: about, text: value.trim(), near, signal: ctl.signal }); if (late()) return;
      const sources = [...new Map(hits.filter(h => h.url).map(h => [h.url, h.name]))];
      show({ rows: hits.map(h => ({ ...h, note: `${[h.area, `within about ${dist(h.km)}`].filter(Boolean).join(', ')}. On OpenStreetMap` })),
        tail: !hits.length ? <p>Nothing certain came up. Add a landmark or barangay, or tap the map.</p> : sources.length > 0 && <p className="from">On OpenStreetMap: {sources.map(([url, name], i) => <span key={url}>{i > 0 && ', '}<a href={url} target="_blank" rel="noopener">{name}</a></span>)}</p> });
    } catch (e) { if (!late()) show({ rows: [], tail: <p>{trouble(e)}</p> }); }
  };
  const clear = () => { turn.current++; lookup.current?.abort(); show({ rows: [] }); };
  return <><Icon name="search" /><input ref={input} id={id} value={value} maxLength={maxLength} autoComplete="off" placeholder={placeholder} onFocus={onFocus} onChange={e => void type(e.target.value)} />
    <div id="found" ref={box}>
      {rows.map((p, i) => <button type="button" key={`${i}${p.name}`} onClick={() => { clear(); onPick(p); }}>{mark(p)}<span><strong>{p.name}</strong><small>{p.note || p.area}</small></span></button>)}
      {tail}
      {offer && <button type="button" onClick={look}><Icon name="globe" size={20} /><span><strong>Look it up online</strong><small>Searches OpenStreetMap</small></span></button>}
    </div></>;
}
