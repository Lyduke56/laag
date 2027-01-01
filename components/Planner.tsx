'use client';
import { useEffect, useLayoutEffect } from 'react';
import { stepDay } from '@/lib/actions';
import { isOpen, usePlanner } from '@/lib/planner';
import { dayColor, resolve } from '@/lib/selectors';
import { openSession, startSession } from '@/lib/session';
import { Dialog } from './forms/Dialog';
import { Password } from './forms/Password';
import { TripMap } from './map/TripMap';
import { MapControls } from './map/MapControls';
import { Edge } from './Edge';
import { Nav } from './Nav';
import { Sheet } from './Sheet';
import { Toast } from './Toast';

export default function Planner() {
  useEffect(startSession, []);
  useArrowKeys();
  const ready = usePlanner(s => !!s.S), open = usePlanner(s => isOpen(s.S)), toastInDialog = usePlanner(s => !!s.toast?.inDialog && !!s.form && !s.closing);
  return <>
    <BodyState />
    <TripMap />
    <MapControls />
    <Nav />
    {ready ? <Sheet /> : <Opening />}
    {open && <Edge />}
    <Dialog />
    {!toastInDialog && <Toast />}
  </>;
}

/** Shown while a shared trip is on its way, or when it did not arrive. */
function Opening() {
  const stuck = usePlanner(s => s.stuck), locked = usePlanner(s => s.locked);
  if (locked) return <main id="sheet"><div id="grab" /><header id="head"><h1>You&apos;re invited</h1><Password hint="Ask whoever sent you the link." onDone={openSession} /></header></main>;
  return <main id="sheet"><div id="grab" /><header id="head"><h1>Group trip planner</h1><p role="status">{stuck || 'Opening your trip…'}</p>{stuck && <button type="button" className="small" onClick={() => void openSession()}>Try again</button>}</header></main>;
}

/** Tells the stylesheet which screen is open. It comes first, so everything after it can measure itself correctly. */
function BodyState() {
  const S = usePlanner(s => s.S), raw = usePlanner(s => s.ui), ui = isOpen(S) ? resolve(S, raw) : raw;
  const mode = !S ? 'loading' : S.trip ? 'trip' : 'empty', accent = isOpen(S) && ui.tab === 'plan' && ui.day !== 'all' ? dayColor(S, ui.day) : 'var(--brand)';
  useLayoutEffect(() => { document.body.dataset.mode = mode; document.body.dataset.tab = ui.tab; document.documentElement.style.setProperty('--accent', accent); }, [mode, ui.tab, accent]);
  const width = usePlanner(s => isOpen(s.S) ? s.widths[ui.tab] : undefined);
  useLayoutEffect(() => { if (width) document.body.style.setProperty('--page', `min(${width}px, calc(100vw - 90px))`); else document.body.style.removeProperty('--page'); }, [width]);
  return null;
}

/** Left and right move between days on the plan. */
function useArrowKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { S, ui, form } = usePlanner.getState();
      if (!isOpen(S) || ui.tab !== 'plan' || form || (e.target instanceof Element && e.target.closest('input,#map,#edge'))) return;
      if ((e.key === 'ArrowRight' && stepDay(1)) || (e.key === 'ArrowLeft' && stepDay(-1))) e.preventDefault();
    };
    document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey);
  }, []);
}
