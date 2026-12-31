import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { attempt, closeForm } from '@/lib/actions';
import { calm } from '@/lib/motion';
import { Icon } from '../art';

/** Something to fix first, and the id of the field to go to. */
export type Problem = { problem: string; at?: string };
/** What saving does: `write` it, then `done` if that worked. */
export type Outcome = Problem | { write?: () => Promise<void>; done?: () => void };

export function DialogTop({ title }: { title: string }) {
  return <div className="dtop"><h2 id="dlgtitle">{title}</h2><button type="button" className="round" aria-label="Close" onClick={() => closeForm()}><Icon name="x" /></button></div>;
}
export function ErrorLine({ children }: { children: ReactNode }) { return <p className="err" id="err" role="alert" hidden={!children}>{children}</p>; }

/** Says what the browser found wrong with a field, in our words. */
function firstProblem(form: HTMLFormElement): Problem | null {
  const bad = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')].find(e => !e.checkValidity()); if (!bad) return null;
  if (bad.id === 'e-amount') return { problem: 'Enter how much was paid.', at: bad.id };
  return { problem: bad.validity.valueMissing || bad.validity.badInput ? `Fill in "${bad.labels?.[0]?.firstElementChild?.textContent ?? 'every field'}" to save.` : bad.validationMessage, at: bad.id };
}

type Props = { title: string; submit: string; save: () => Outcome; children: ReactNode; remove?: { label: string; run: () => Problem | void } };
/** The frame every form shares: title, fields, one error line, and the buttons that save and delete. */
export function FormShell({ title, submit, save, remove, children }: Props) {
  const form = useRef<HTMLFormElement>(null), foot = useRef<HTMLElement>(null), [error, setError] = useState<(Problem & { n: number }) | null>(null), [busy, setBusy] = useState(false);
  const fail = (p: Problem) => setError(e => ({ ...p, n: (e?.n ?? 0) + 1 }));
  useLayoutEffect(() => {
    if (!error) return; if (error.at) document.getElementById(error.at)?.focus();
    if (!calm) foot.current?.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), 320);
  }, [error]);
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return;
    const out = firstProblem(form.current!) ?? save(); if ('problem' in out) return fail(out);
    setBusy(true); if (out.write && !await attempt(out.write)) { setBusy(false); return; }
    closeForm(); out.done?.();
  };
  return <form noValidate ref={form} onSubmit={onSubmit}>
    <DialogTop title={title} />
    {children}
    <ErrorLine>{error?.problem}</ErrorLine>
    <footer ref={foot}>{remove && <button type="button" className="round danger" aria-label={remove.label} onClick={() => { const p = remove.run(); if (p) fail(p); }}><Icon name="trash-2" /></button>}<button className={`go${busy ? ' busy' : ''}`} disabled={busy}>{submit}</button></footer>
  </form>;
}
