import { useLayoutEffect, useRef } from 'react';
import { add, go } from '@/lib/actions';
import type { IconName } from '@/lib/icons';
import { isOpen, usePlanner } from '@/lib/planner';
import type { Tab } from '@/lib/types';
import { Icon } from './art';

const TABS: [Tab, IconName, string][] = [['plan', 'map', 'Plan'], ['calendar', 'calendar-days', 'Calendar'], ['stays', 'house', 'Stays'], ['budget', 'wallet', 'Budget'], ['group', 'users', 'Group']];
const ADDS: Partial<Record<Tab, string>> = { budget: 'Log expense', group: 'Add person', stays: 'Add a place to stay' };

export function Nav() {
  const open = usePlanner(s => isOpen(s.S)), tab = usePlanner(s => s.ui.tab), nav = useRef<HTMLElement>(null), glide = useRef<HTMLElement>(null);
  // The line slides under the open tab.
  useLayoutEffect(() => {
    if (!open) return; let live = true;
    const move = () => { const on = nav.current?.querySelector<HTMLElement>('[aria-current]'); if (live && on && glide.current) Object.assign(glide.current.style, { width: `${on.offsetWidth}px`, transform: `translateX(${on.offsetLeft}px)` }); };
    move(); addEventListener('resize', move); void document.fonts?.ready.then(move);
    return () => { live = false; removeEventListener('resize', move); };
  }, [open, tab]);
  return <nav id="nav" aria-label="Views" ref={nav}>{open && <>
    <i className="glide" ref={glide} />
    {TABS.map(([k, icon, label]) => <button type="button" key={k} aria-current={k === tab ? 'page' : undefined} onClick={() => go(k)}><Icon name={icon} size={22} /><span>{label}</span></button>)}
    <button type="button" className="plus" aria-label={ADDS[tab] ?? 'Add activity'} onClick={add}><Icon name="plus" size={24} /><span>Add</span></button>
  </>}</nav>;
}
