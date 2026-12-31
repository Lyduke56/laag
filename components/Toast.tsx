import { useLayoutEffect, useRef } from 'react';
import { attempt, hideToast } from '@/lib/actions';
import { calm, EASE } from '@/lib/motion';
import { usePlanner } from '@/lib/planner';

let shown = 0;
/** A short message, sometimes with Undo. One raised on the page stays behind a dialog opened after it. */
export function Toast() {
  const toast = usePlanner(s => s.toast), ref = useRef<HTMLDivElement>(null), key = toast?.key ?? 0;
  useLayoutEffect(() => {
    if (!key || key === shown) return; shown = key; // moving in or out of a dialog does not replay the entrance
    if (!calm) ref.current?.animate([{ opacity: 0, translate: '0 24px' }, { opacity: 1, translate: '0 0' }], { duration: 350, easing: EASE });
  }, [key]);
  return <div id="toast" role="status" ref={ref} hidden={!toast}>{toast && <><span>{toast.text}</span>{toast.undo && <button type="button" onClick={() => { const { undo } = toast; hideToast(); if (undo) void attempt(undo); }}>Undo</button>}</>}</div>;
}
