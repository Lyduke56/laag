import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { setSnap, stepDay } from '@/lib/actions';
import { fitMap } from '@/lib/actions';
import { calm } from '@/lib/motion';
import { isOpen, usePlanner } from '@/lib/planner';
import { days, resolve, type Ui } from '@/lib/selectors';
import type { OpenTrip, Tab } from '@/lib/types';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import { FlipView } from './FlipView';
import { Hero } from './Hero';
import { TripHead } from './TripHead';
import { Budget } from './tabs/Budget';
import { Calendar } from './tabs/Calendar';
import { Group } from './tabs/Group';
import { Plan } from './tabs/Plan';
import { Stays } from './tabs/Stays';

export type TabProps = { S: OpenTrip; ui: Ui };
const VIEWS: Record<Tab, (p: TabProps) => React.ReactNode> = { plan: Plan, calendar: Calendar, stays: Stays, budget: Budget, group: Group };
const NEXT = { peek: 'half', half: 'full', full: 'half' } as const;

/** The panel: the trip's header and whichever tab is open, or the first screen when there is no trip. */
export function Sheet() {
  const S = usePlanner(s => s.S), raw = usePlanner(s => s.ui), snap = usePlanner(s => s.snap), ref = useRef<HTMLElement>(null), open = isOpen(S);
  useSheetDrag(ref, snap, raw.tab, open);
  const cycle = () => { setSnap(NEXT[snap]); setTimeout(fitMap, calm ? 0 : 60); };
  return <main id="sheet" ref={ref} data-snap={snap}>
    <button type="button" id="grab" aria-label="Resize panel" onClick={cycle} />
    {open ? <Trip S={S} ui={resolve(S, raw)} /> : <><header id="head" /><div id="view"><Hero /></div></>}
  </main>;
}

function Trip({ S, ui }: TabProps) {
  const View = VIEWS[ui.tab], screen = ui.tab + (ui.tab === 'plan' ? ui.day : ui.tab === 'calendar' ? ui.cal : '');
  const from = useDirection(S, ui, screen), swipe = useDaySwipe(ui.tab === 'plan');
  return <><header id="head"><TripHead S={S} ui={ui} /></header><div className="swipe" {...swipe}><FlipView screen={screen} from={from} onScreen={settle}><View S={S} ui={ui} /></FlipView></div></>;
}
/** A later day comes in from the right, an earlier one from the left. */
function useDirection(S: OpenTrip, ui: Ui, screen: string) {
  const [last, setLast] = useState({ screen, tab: ui.tab, day: ui.day, from: 0 });
  if (last.screen === screen) return last.from;
  const order = ['all', ...days(S)], from = last.tab === 'plan' && ui.tab === 'plan' ? Math.sign(order.indexOf(ui.day) - order.indexOf(last.day)) : 0;
  setLast({ screen, tab: ui.tab, day: ui.day, from }); return from;
}
/** After a change of screen: show the chosen day in the strip, and start the calendar at the first activity. */
function settle(view: HTMLElement) {
  document.querySelector('.strip [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' });
  const grid = view.querySelector('.grid'); if (!grid) return;
  const top = Math.min(...[...grid.querySelectorAll<HTMLElement>('.col .ev')].map(e => e.offsetTop), 1e4); if (top < 1e4) grid.scrollTop = Math.max(0, top - 20);
}
/** Swipe the day's list sideways to change day. */
function useDaySwipe(on: boolean) {
  const start = useRef<[number, number] | null>(null);
  useEffect(() => { start.current = null; }, [on]);
  return {
    onTouchStart(e: TouchEvent) { start.current = on && e.touches.length === 1 && !(e.target as Element).closest('.todo') ? [e.touches[0].clientX, e.touches[0].clientY] : null; },
    onTouchEnd(e: TouchEvent) {
      if (!start.current) return; const [x, y] = start.current, t = e.changedTouches[0], dx = t.clientX - x, dy = t.clientY - y; start.current = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) stepDay(dx < 0 ? 1 : -1);
    },
  };
}
