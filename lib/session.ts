// Decides which trip is open: the one kept in this browser, or a shared one from an invite link.
import { closeForm, deleteTrip, hideToast, notify, openForm } from './actions';
import { current, firstUi, isOpen, usePlanner } from './planner';
import { forgetLocal, openLocalStore } from './store/local';
import { createTrip, isSnapshot, joinTrip, openSharedStore, readSnapshot, TripGone, type SharedStore, type Snapshot } from './store/shared';
import { canShare, NeedsPassword, supabase } from './store/supabase';

/** The open shared trip, kept so it can be read without a signal. */
const OPEN = 'laag-shared-trip';
/** Every shared trip opened here, by invite. */
const KNOWN = 'laag-shared-trips';
export type Known = { token: string; name: string };

function read(key: string): unknown { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } }
function write(key: string, v: unknown) { try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* full or blocked: the link still works */ } }
export const knownTrips = () => { const v = read(KNOWN); return Array.isArray(v) ? v.filter((x): x is Known => typeof x?.token === 'string' && typeof x?.name === 'string') : []; };

// The token sits after the #, which browsers never send to a server.
const TOKEN = /^#join=([0-9a-f]{32})$/;
const inLink = () => TOKEN.exec(location.hash)?.[1];
const dropLink = () => { if (inLink()) history.replaceState(null, '', location.pathname + location.search); };
export const inviteLink = (token: string) => `${location.origin}${location.pathname}#join=${token}`;
export const openTrip = (token: string) => { closeForm(true); location.hash = `join=${token}`; };

const set = usePlanner.setState;
/** Goes up each time another trip is opened, so answers meant for the one before are ignored. */
let turn = 0;
function clear() { usePlanner.getState().store?.close(); hideToast(); set({ store: null, S: null, ui: firstUi(), dest: null, stuck: '', locked: false }); }

/** Opens the trip kept in this browser. Shared trips stay as they are, and can be opened again. */
export function openLocal() {
  turn++; clear(); write(OPEN, null); dropLink();
  set({ store: openLocalStore(S => set({ S })) });
}
function openShared(first: Snapshot): SharedStore {
  clear();
  const mine = turn, store = openSharedStore(supabase, first, {
    onChange: S => set({ S }),
    onSnapshot: s => { write(OPEN, s); write(KNOWN, [{ token: s.token, name: readSnapshot(s).trip!.name }, ...knownTrips().filter(x => x.token !== s.token)].slice(0, 20)); },
    onGone: () => { if (mine === turn) gone(first.token); },
  });
  set({ store }); return store;
}
function forget(token: string) { write(KNOWN, knownTrips().filter(x => x.token !== token)); closeForm(true); openLocal(); }
function gone(token: string) { forget(token); notify('That shared trip was deleted, or the link is not right.'); }

/** Opens whatever this visit is for. */
export async function openSession() {
  const mine = ++turn, saved = read(OPEN), kept = isSnapshot(saved) ? saved : null, token = inLink() ?? kept?.token;
  if (!token || !canShare) { const lost = inLink(); openLocal(); if (lost) notify('Shared trips are not set up on this site.'); return; }
  // Show the last copy at once, then catch up. Joining again is harmless.
  const store = kept?.token === token ? openShared(kept) : (clear(), null);
  try { const s = await joinTrip(supabase, token); if (mine !== turn) return; if (store) store.take(s); else openShared(s); }
  catch (e) {
    if (mine !== turn) return; if (e instanceof TripGone) return gone(token);
    if (e instanceof NeedsPassword) { clear(); set({ locked: true }); return; }
    console.error(e); if (store) notify('No connection to the shared trip. This is the last copy you saw.'); else set({ stuck: 'The shared trip did not open. Check your connection, then try again.' });
  }
}
/** Starts the planner, and follows invite links opened in the same tab. Returns a way to stop. */
export function startSession() {
  const follow = () => { const t = inLink(); if (t && t !== usePlanner.getState().store?.invite) { closeForm(true); void openSession(); } };
  addEventListener('hashchange', follow); void openSession();
  return () => { turn++; removeEventListener('hashchange', follow); usePlanner.getState().store?.close(); };
}

/** Moves the trip from this browser to the shared database, and shows its invite. */
export async function shareTrip() {
  const { S, ui } = usePlanner.getState(); if (!isOpen(S)) return;
  const s = await createTrip(supabase, S); turn++; openShared(s); forgetLocal(); set({ ui }); openForm({ kind: 'invite' });
}
/** Deletes a trip kept here. A shared one is only taken off this device: with one login for everybody, nobody gets to delete it for the rest. */
export function endTrip() {
  const { invite } = current().store; if (!invite) return deleteTrip();
  openForm({ kind: 'confirm', title: 'Leave this trip?', text: 'It stays as it is for everyone else. To come back, open the invite link again.', yes: 'Leave trip', run: async () => forget(invite) });
}
