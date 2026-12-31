import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { fitMap, setSnap } from '@/lib/actions';
import { calm } from '@/lib/motion';
import { panelHeight, wide } from '@/lib/panel';
import { usePlanner, type Snap } from '@/lib/planner';
import type { Tab } from '@/lib/types';

const SNAPS: Snap[] = ['peek', 'half', 'full'];
/** On phones the panel is a bottom sheet with three resting heights, dragged by its handle or its header. */
export function useSheetDrag(sheet: RefObject<HTMLElement | null>, snap: Snap, tab: Tab, open: boolean) {
  useLayoutEffect(() => {
    const el = sheet.current, rest = () => el?.style.setProperty('height', wide.matches ? '' : `${panelHeight(snap)}px`);
    const dock = () => { rest(); fitMap(); };
    rest(); addEventListener('resize', rest); wide.addEventListener('change', dock);
    return () => { removeEventListener('resize', rest); wide.removeEventListener('change', dock); };
  }, [sheet, snap, tab, open]);

  useEffect(() => {
    const el = sheet.current; if (!el) return;
    let d: { id: number; y: number; h: number; t: number; last: number; v: number; on: boolean } | null = null, dragged = 0;
    const down = (e: PointerEvent) => { if (!wide.matches && !e.button && (e.target as Element).closest('#grab,#head')) d = { id: e.pointerId, y: e.clientY, h: el.offsetHeight, t: e.timeStamp, last: e.clientY, v: 0, on: false }; };
    const move = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const dy = e.clientY - d.y;
      if (!d.on) { if (Math.abs(dy) < 6) return; d.on = true; el.classList.add('drag'); }
      d.v = .7 * (e.clientY - d.last) / Math.max(1, e.timeStamp - d.t) + .3 * d.v; d.last = e.clientY; d.t = e.timeStamp;
      el.style.height = `${Math.max(120, Math.min(panelHeight('full'), d.h - dy))}px`;
    };
    const up = (e: PointerEvent) => {
      if (!d || e.pointerId !== d.id) return;
      const was = d; d = null; if (!was.on) return;
      el.classList.remove('drag'); dragged = Date.now();
      const h = el.offsetHeight - was.v * 180, next = [...SNAPS].sort((a, b) => Math.abs(panelHeight(a) - h) - Math.abs(panelHeight(b) - h))[0], changed = next !== usePlanner.getState().snap;
      el.style.height = `${panelHeight(next)}px`; setSnap(next);
      if (changed) setTimeout(fitMap, calm ? 0 : 60);
    };
    // Letting go after a drag also fires a click; ignore that one.
    const click = (e: MouseEvent) => { if (Date.now() - dragged < 60) { e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('click', click, true);
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('click', click, true); };
  }, [sheet]);
}
