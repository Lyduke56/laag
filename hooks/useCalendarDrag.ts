import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { moveStop } from '@/lib/actions';
import { mins, span, toClock } from '@/lib/dates';
import { calm, EASE } from '@/lib/motion';
import type { Stop } from '@/lib/types';

/** An activity in the hand: how far it has moved in pixels, and where it would land. */
export type Lifted = { id: string; x: number; y: number; date: string; start: string };
const STEP = 15; // minutes

/**
 * Drags activities around the hourly calendar in steps of 15 minutes. `hour` is the height of an hour in pixels.
 * A mouse lifts an activity as it moves; touch needs a short hold, so the grid can still scroll.
 */
export function useCalendarDrag(grid: RefObject<HTMLElement | null>, stops: Stop[], hour: number) {
  const [lifted, setLifted] = useState<Lifted | null>(null), latest = useRef(stops);
  useEffect(() => { latest.current = stops; }, [stops]);
  useEffect(() => {
    const root = grid.current; if (!root) return;
    type Drag = { el: HTMLElement; s: Stop; col: HTMLElement; id: number; x: number; y: number; touch: boolean; hold?: ReturnType<typeof setTimeout>; now: Lifted | null };
    let drag: Drag | null = null;
    const lift = () => {
      if (!drag) return;
      drag.now = { id: drag.s.id, x: 0, y: 0, date: drag.s.date, start: drag.s.start }; setLifted(drag.now);
      try { drag.el.setPointerCapture(drag.id); } catch { /* the pointer is already gone */ }
      navigator.vibrate?.(8);
    };
    const down = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>('.col .ev'), col = el?.closest<HTMLElement>('.col'), s = latest.current.find(x => x.id === el?.dataset.stop);
      if (!el || !col || !s || e.button || drag) return;
      drag = { el, s, col, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch', now: null };
      if (drag.touch) drag.hold = setTimeout(lift, 280);
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.now) {
        if (Math.hypot(dx, dy) < 7) return;
        if (drag.touch) { clearTimeout(drag.hold); drag = null; return; } // scrolling, not dragging
        lift();
      }
      const over = [...root.querySelectorAll<HTMLElement>('.col')].find(c => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
      const from = mins(drag.s.start), px = hour * STEP / 60, steps = Math.max(-Math.floor(from / STEP), Math.min(Math.floor((1425 - from) / STEP), Math.round(dy / px)));
      const x = over ? over.getBoundingClientRect().left - drag.col.getBoundingClientRect().left : drag.now!.x;
      drag.now = { id: drag.s.id, x, y: steps * px, date: over?.dataset.col ?? drag.now!.date, start: toClock(from + steps * STEP) }; setLifted(drag.now);
    };
    const up = async (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { s, now, el, hold } = drag; clearTimeout(hold); drag = null; if (!now) return;
      // Letting go also fires a click, which would open the activity.
      const swallow = (x: MouseEvent) => { x.stopPropagation(); x.preventDefault(); };
      addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, true), 60);
      if (e.type !== 'pointercancel' && (now.date !== s.date || now.start !== s.start)) {
        const [a, b] = span(s), was = el.getBoundingClientRect();
        await moveStop(s, { date: now.date, start: now.start, end: s.end ? toClock(mins(now.start) + b - a) : '' });
        flushSync(() => setLifted(null));
        const to = root.querySelector(`[data-stop="${CSS.escape(s.id)}"]`), r = to?.getBoundingClientRect();
        if (to && r && !calm) to.animate([{ transform: `translate(${was.left - r.left}px,${was.top - r.top}px) scale(1.03)` }, { transform: 'none' }], { duration: 260, easing: EASE });
      } else setLifted(null);
    };
    const still = (e: TouchEvent) => { if (drag?.now) e.preventDefault(); }, noMenu = (e: Event) => { if ((e.target as Element).closest('.ev')) e.preventDefault(); };
    root.addEventListener('pointerdown', down); root.addEventListener('touchmove', still, { passive: false }); root.addEventListener('contextmenu', noMenu);
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    return () => {
      clearTimeout(drag?.hold); root.removeEventListener('pointerdown', down); root.removeEventListener('touchmove', still); root.removeEventListener('contextmenu', noMenu);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    };
  }, [grid, hour]);
  return lifted;
}
