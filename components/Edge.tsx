import { useRef } from 'react';
import { resizePanel } from '@/lib/actions';
import { MIN_PAGE, maxPage, pageWidth } from '@/lib/panel';
import { usePlanner } from '@/lib/planner';

/** The edge between the panel and the map on wide screens. Drag it, use the arrow keys, or double-click to go back to the usual width. */
export function Edge() {
  const tab = usePlanner(s => s.ui.tab), custom = usePlanner(s => s.widths[s.ui.tab]), from = useRef<{ x: number; w: number; now: number } | null>(null), now = custom ?? pageWidth(tab);
  const end = () => { const d = from.current; from.current = null; document.body.classList.remove('sizing'); if (d && d.now !== d.w) resizePanel(tab, d.now); };
  return <div id="edge" role="separator" aria-orientation="vertical" aria-label="Panel width" aria-valuemin={MIN_PAGE} aria-valuemax={maxPage()} aria-valuenow={Math.round(now)} tabIndex={0} title="Drag to resize. Double-click to reset."
    onPointerDown={e => { if (e.button) return; const w = pageWidth(tab); from.current = { x: e.clientX, w, now: w }; e.currentTarget.setPointerCapture(e.pointerId); document.body.classList.add('sizing'); }}
    // While dragging, only the stylesheet's width changes; the rest of the page hears about it once, at the end.
    onPointerMove={e => { const d = from.current; if (!d) return; d.now = Math.round(Math.max(MIN_PAGE, Math.min(maxPage(), d.w + e.clientX - d.x))); document.body.style.setProperty('--page', `${d.now}px`); }}
    onPointerUp={end} onPointerCancel={end} onDoubleClick={() => resizePanel(tab, null)}
    onKeyDown={e => { const by = { ArrowLeft: -24, ArrowRight: 24 }[e.key]; if (by) resizePanel(tab, pageWidth(tab) + by); else if (e.key === 'Home') resizePanel(tab, null); else return; e.preventDefault(); }}><i /></div>;
}
