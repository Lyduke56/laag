// Numbers that count up, rings that sweep and bars that grow, each from the value it last showed.
import { useLayoutEffect, useRef } from 'react';
import { cash } from '@/lib/money';
import { calm, EASE } from '@/lib/motion';

const seen = new Map<string, number>();
const recall = (id: string, to: number) => { const from = seen.get(id) ?? 0; seen.set(id, to); return from; };

/** An amount in pesos. The number is written straight to the page, so counting does not redraw anything else. */
export function Figure({ id, value }: { id: string; value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, from = recall(id, value), write = (n: number) => { el.textContent = cash(n).replace('₱', ''); };
    write(value); if (calm || from === value) return;
    const t0 = performance.now(); let frame = requestAnimationFrame(function step(t) {
      const p = Math.min(1, (t - t0) / 800); write(p === 1 ? value : Math.round(from + (value - from) * (1 - (1 - p) ** 4)));
      if (p < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [id, value]);
  return <span className="fig"><span className="cur">₱</span><span ref={ref} /></span>;
}
/** Part of the budget ring: `length` percent of it, starting at `offset` percent. */
export function Arc({ id, className, length, offset }: { id: string; className: string; length: number; offset: number }) {
  const ref = useRef<SVGCircleElement>(null), at = (l: number, o: number) => ({ strokeDasharray: `${l} 100`, strokeDashoffset: `${-o}` });
  useLayoutEffect(() => {
    const l0 = recall(id, length), o0 = seen.has(`${id}@`) ? recall(`${id}@`, offset) : offset; seen.set(`${id}@`, offset);
    if (!calm && (l0 !== length || o0 !== offset)) ref.current!.animate([at(l0, o0), at(length, offset)], { duration: 900, easing: EASE });
  }, [id, length, offset]);
  return <circle ref={ref} cx="60" cy="60" r="52" pathLength={100} className={className} style={{ ...at(length, offset), opacity: length > .05 ? 1 : 0 }} />;
}
export function Bar({ id, className, percent }: { id: string; className: string; percent: number }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => { const from = recall(id, percent); if (!calm && from !== percent) ref.current!.animate([{ width: `${from}%` }, { width: `${percent}%` }], { duration: 800, easing: EASE }); }, [id, percent]);
  return <i ref={ref} className={className} style={{ width: `${percent}%` }} />;
}
