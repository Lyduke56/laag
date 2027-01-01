import { useRef, useState } from 'react';
import { attempt, notify } from '@/lib/actions';
import { usePlanner } from '@/lib/planner';
import { inviteLink, shareTrip } from '@/lib/session';
import { signedIn } from '@/lib/store/supabase';
import { DialogTop } from './FormShell';
import { Password } from './Password';

/** Turns a trip kept in this browser into a shared one, then hands out its link. */
export function InviteForm() {
  const store = usePlanner(s => s.store), name = usePlanner(s => s.S?.trip?.name ?? ''), [busy, setBusy] = useState(false), [locked, setLocked] = useState(false), field = useRef<HTMLInputElement>(null);
  // The form for the finished link opens by itself once the trip is shared.
  const create = async () => { setBusy(true); await attempt(async () => { if (await signedIn()) await shareTrip(); else setLocked(true); }); setBusy(false); };
  if (!store?.invite && locked) return <Password hint="Sharing needs the password your group uses." onDone={create}><DialogTop title="Invite the group" /></Password>;
  if (!store?.invite) return <form noValidate onSubmit={e => { e.preventDefault(); if (!busy) void create(); }}>
    <DialogTop title="Invite the group" />
    <p>Get one link for your group chat. Everyone who opens it sees the same trip, and changes show up for everybody. They need the group password once.</p>
    <p className="under">Anyone with both can see and change everything, expenses included.</p>
    <footer><button className={`go${busy ? ' busy' : ''}`} disabled={busy}>Create invite link</button></footer>
  </form>;
  const url = inviteLink(store.invite);
  const copy = async () => { try { await navigator.clipboard.writeText(url); notify('Link copied'); } catch { field.current?.select(); notify('Copy the selected link.'); } };
  const send = async () => { try { await navigator.share({ title: name, url }); } catch (e) { if ((e as Error).name !== 'AbortError') await copy(); } };
  const canSend = typeof navigator.share === 'function' && matchMedia('(pointer:coarse)').matches;
  return <form noValidate onSubmit={e => { e.preventDefault(); void (canSend ? send() : copy()); }}>
    <DialogTop title="Invite the group" />
    <label className="f" htmlFor="invite"><span>Invite link</span><input id="invite" ref={field} readOnly value={url} onFocus={e => e.target.select()} /></label>
    <p className="under">Send the group password too. Anyone with both can see and change everything, expenses included.</p>
    <footer>{canSend && <button type="button" onClick={copy}>Copy</button>}<button className="go">{canSend ? 'Send link' : 'Copy link'}</button></footer>
  </form>;
}
