'use client';
import { useEffect, useLayoutEffect } from 'react';
import { stepDay } from '@/lib/actions';
import { isOpen, usePlanner } from '@/lib/planner';
import { dayColor, resolve } from '@/lib/selectors';
import { openLocalStore } from '@/lib/store/local';
import { Dialog } from './forms/Dialog';
import { TripMap } from './map/TripMap';
import { MapControls } from './map/MapControls';
import { Nav } from './Nav';
import { Sheet } from './Sheet';
import { Toast } from './Toast';

export default function Planner() {
  useEffect(() => {
    const store = openLocalStore(S => usePlanner.setState({ S }));
    usePlanner.setState({ store });
    return () => store.close();
  }, []);
  useArrowKeys();
  const ready = usePlanner(s => !!s.S), toastInDialog = usePlanner(s => !!s.toast?.inDialog && !!s.form && !s.closing);
  return <>
    <BodyState />
    <TripMap />
    <MapControls />
    <Nav />
    {ready && <Sheet />}
    <Dialog />
    {!toastInDialog && <Toast />}
  </>;
}

/** Tells the stylesheet which screen is open. It comes first, so everything after it can measure itself correctly. */
function BodyState() {
  const S = usePlanner(s => s.S), raw = usePlanner(s => s.ui), ui = isOpen(S) ? resolve(S, raw) : raw;
  const mode = !S ? 'loading' : S.trip ? 'trip' : 'empty', accent = isOpen(S) && ui.tab === 'plan' && ui.day !== 'all' ? dayColor(S, ui.day) : 'var(--brand)';
  useLayoutEffect(() => { document.body.dataset.mode = mode; document.body.dataset.tab = ui.tab; document.documentElement.style.setProperty('--accent', accent); }, [mode, ui.tab, accent]);
  return null;
}

/** Left and right move between days on the plan. */
function useArrowKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const { S, ui, form } = usePlanner.getState();
      if (!isOpen(S) || ui.tab !== 'plan' || form || (e.target instanceof Element && e.target.closest('input,#map'))) return;
      if ((e.key === 'ArrowRight' && stepDay(1)) || (e.key === 'ArrowLeft' && stepDay(-1))) e.preventDefault();
    };
    document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey);
  }, []);
}
