import { useState, type ReactNode } from 'react';
import { unlock } from '@/lib/store/supabase';
import { Field } from './fields';
import { ErrorLine } from './FormShell';

/** Asks for the password the group shares. It is needed once on each device. */
export function Password({ hint, onDone, children }: { hint: string; onDone: () => unknown; /** A heading, in a dialog. */ children?: ReactNode }) {
  const [password, setPassword] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); if (busy) return; if (!password) return setError('Type the group password.');
    setBusy(true); setError('');
    try { if (await unlock(password)) return void await onDone(); setError('That is not the group password.'); }
    catch (e) { console.error(e); setError('The password could not be checked. Check your connection, or wait a minute, then try again.'); }
    setBusy(false);
  };
  return <form noValidate onSubmit={submit} className="password">
    {children}
    <p>{hint} You only need it once on this device.</p>
    <Field id="password" label="Group password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
    <ErrorLine>{error}</ErrorLine>
    <button className={`go${busy ? ' busy' : ''}`} disabled={busy}>Continue</button>
  </form>;
}
