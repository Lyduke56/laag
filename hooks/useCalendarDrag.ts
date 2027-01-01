import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { moveStop } from '@/lib/actions';
import { span, toClock } from '@/lib/dates';
import { calm, EASE } from '@/lib/motion';
import type { Stop } from '@/lib/types';

/** What is being done: moving an activity, changing when it ends, or giving a time to one without. */
type Way = 'move' | 'end' | 'place';
/** An activity in the hand: how far it has moved in pixels, and when it would be. `start` is '' while it has no time. */
export type Lifted = { id: string; way: Way; x: number; y: number; date: string; start: string; end: string };
type Drag = { el: HTMLElement; s: Stop; way: Way; id: number; x: number; y: number; at: { clientX: number; clientY: number }; scroll: number; touch: boolean; /** It has been away from the top and bottom edges. */ among: boolean; /** Since when it has been held near one, or 0. */ held: number; hold?: ReturnType<typeof setTimeout>; now: Lifted | null };
const STEP = 15; // minutes
const EDGE = 44; // pixels from the edge of the grid where holding an activity scrolls it
const PUSH = 12; // pixels towards an edge that count as meaning it
const WAIT = 250; // milliseconds held there before it scrolls, so passing by does nothing

/**
 * Drags activities around the hourly calendar in steps of 15 minutes. `hour` is the height of an hour in pixels.
 * A mouse lifts an activity as it moves; touch needs a short hold, so the grid can still scroll.
 */
export function useCalendarDrag(grid: RefObject<HTMLElement | null>, stops: Stop[], hour: number) {
  const [lifted, setLifted] = useState<Lifted | null>(null), latest = useRef(stops);
  useEffect(() => { latest.current = stops; }, [stops]);
  useEffect(() => {
    const root = grid.current; if (!root) return;
    let drag: Drag | null = null, frame = 0;
    const px = hour / 60, snap = (m: number) => Math.round(m / STEP) * STEP;
    const columns = () => [...root.querySelectorAll<HTMLElement>('.col')];

    /** Where the activity is, given the pointer and how far the grid has scrolled since. */
    const follow = () => {
      if (!drag?.now) return;
      const { s, way, at, now } = drag, dy = at.clientY - drag.y + root.scrollTop - drag.scroll;
      const over = columns().find(c => { const r = c.getBoundingClientRect(); return at.clientX >= r.left && at.clientX < r.right; }), date = over?.dataset.col ?? now.date;
      if (way === 'place') {
        const top = over?.getBoundingClientRect().top ?? Infinity, first = +(root.dataset.first ?? 0) * 60;
        // Between the day's name and the first hour, it stays without a time.
        const m = Math.min(1440 - 60, snap(first + (at.clientY - top) / px)), timed = at.clientY >= Math.max(top, root.getBoundingClientRect().top + headHeight(root));
        drag.now = { ...now, date, start: timed ? toClock(m) : '', end: timed ? toClock(m + 60) : '' };
      } else {
        const [a, b] = span(s), lasts = b - a;
        if (way === 'end') {
          const end = Math.max(a + STEP, Math.min(Math.max(1440, b), snap((s.end ? b : a + 60) + dy / px)));
          drag.now = { ...now, end: toClock(end) };
        } else {
          const steps = Math.max(-Math.floor(a / STEP), Math.min(Math.floor((1425 - a) / STEP), Math.round(dy / px / STEP))), start = a + steps * STEP;
          const home = columns().find(c => c.dataset.col === s.date), x = over && home ? over.getBoundingClientRect().left - home.getBoundingClientRect().left : now.x;
          drag.now = { ...now, x, y: steps * STEP * px, date, start: toClock(start), end: s.end ? toClock(start + lasts) : '' };
        }
      }
      setLifted(drag.now);
    };
    /**
     * Held near an edge, the grid keeps scrolling that way. An activity picked up near an edge must first be pushed towards
     * it, or be away from it for a moment, so that the hours do not slide under a drag that is going elsewhere.
     */
    const scroll = () => {
      if (!drag?.now) return;
      const r = root.getBoundingClientRect(), { way, x: x0, y: y0, at: { clientX: x, clientY: y } } = drag, pull = (room: number) => room < EDGE ? Math.min(EDGE, EDGE - room) / 4 : 0;
      const up = y - r.top - headHeight(root), down = r.bottom - y, before = [root.scrollTop, root.scrollLeft]; if (up > EDGE && down > EDGE) drag.among = true;
      const dy = (drag.among || y > y0 + PUSH ? pull(down) : 0) - (drag.among || (y < y0 - PUSH && way !== 'place') ? pull(up) : 0);
      const dx = way === 'end' ? 0 : x > x0 + PUSH ? pull(r.right - x) : x < x0 - PUSH ? -pull(x - r.left - 58) : 0, now = performance.now();
      if (!dx && !dy) drag.held = 0; else drag.held ||= now;
      if (drag.held && now - drag.held > WAIT) { root.scrollTop += dy; root.scrollLeft += dx; }
      if (root.scrollTop !== before[0] || root.scrollLeft !== before[1]) follow();
      frame = requestAnimationFrame(scroll);
    };
    const lift = () => {
      if (!drag) return;
      const { s, way } = drag; drag.now = { id: s.id, way, x: 0, y: 0, date: s.date, start: s.start, end: s.end }; setLifted(drag.now);
      try { drag.el.setPointerCapture(drag.id); } catch { /* the pointer is already gone */ }
      navigator.vibrate?.(8); frame = requestAnimationFrame(scroll);
    };
    const down = (e: PointerEvent) => {
      const on = e.target as Element, el = on.closest<HTMLElement>('.ev'), s = latest.current.find(x => x.id === el?.dataset.stop);
      if (!el || !s || e.button || drag) return;
      drag = { el, s, way: !s.start ? 'place' : on.closest('.pull') ? 'end' : 'move', id: e.pointerId, x: e.clientX, y: e.clientY, at: e, scroll: root.scrollTop, touch: e.pointerType === 'touch', among: false, held: 0, now: null };
      if (drag.touch) drag.hold = setTimeout(lift, 280);
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.now) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
        if (drag.touch) { clearTimeout(drag.hold); drag = null; return; } // scrolling, not dragging
        lift();
      }
      drag.at = e; follow();
    };
    const up = async (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { s, now, el, hold, way } = drag; clearTimeout(hold); cancelAnimationFrame(frame); drag = null; if (!now) return;
      // Letting go also fires a click, which would open the activity or add one. A quick tap on Undo is not that click.
      const swallow = (x: MouseEvent) => { if ((x.target as Element).closest('#toast')) return; x.stopPropagation(); x.preventDefault(); };
      addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, true), 60);
      if (e.type !== 'pointercancel' && (now.date !== s.date || now.start !== s.start || now.end !== s.end)) {
        const was = el.getBoundingClientRect();
        await moveStop(s, { date: now.date, start: now.start, end: now.end });
        flushSync(() => setLifted(null));
        const to = way === 'move' && root.querySelector(`[data-stop="${CSS.escape(s.id)}"]`), r = to && to.getBoundingClientRect();
        if (to && r && !calm) to.animate([{ transform: `translate(${was.left - r.left}px,${was.top - r.top}px) scale(1.03)` }, { transform: 'none' }], { duration: 260, easing: EASE });
      } else setLifted(null);
    };
    const still = (e: TouchEvent) => { if (drag?.now) e.preventDefault(); }, noMenu = (e: Event) => { if ((e.target as Element).closest('.ev')) e.preventDefault(); };
    root.addEventListener('pointerdown', down); root.addEventListener('touchmove', still, { passive: false }); root.addEventListener('contextmenu', noMenu);
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    return () => {
      clearTimeout(drag?.hold); cancelAnimationFrame(frame); root.removeEventListener('pointerdown', down); root.removeEventListener('touchmove', still); root.removeEventListener('contextmenu', noMenu);
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    };
  }, [grid, hour]);
  return lifted;
}
/** The height of the rows that stay at the top while the hours scroll: the days, and activities without a time. */
const headHeight = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('.hr:not(.hrs)')].reduce((n, e) => n + e.offsetHeight, 0);
