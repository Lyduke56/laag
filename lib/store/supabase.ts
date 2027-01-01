// The shared store's connection to Supabase. The library is loaded only once a trip is shared.
import type { SupabaseClient } from '@supabase/supabase-js';
import { TripGone, type Backend } from './shared';

const SITE = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, LOGIN = process.env.NEXT_PUBLIC_SUPABASE_LOGIN;
/** Without a database set up, trips stay in the browser and nothing offers to share them. */
export const canShare = !!(SITE && KEY && LOGIN);

/** A weak signal can leave a request hanging for minutes; give up sooner, so the page can say so. */
const patient: typeof fetch = (url, init) => fetch(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(15_000) });

let client: Promise<SupabaseClient> | null = null;
const connect = () => client ??= import('@supabase/supabase-js')
  .then(({ createClient }) => createClient(SITE!, KEY!, { auth: { detectSessionInUrl: false }, global: { fetch: patient } }))
  .catch(e => { client = null; throw e; });
/** Nobody has typed the group's password in this browser yet, or it stopped counting. */
export class NeedsPassword extends Error { constructor() { super('The group password is needed'); this.name = 'NeedsPassword'; } }
async function ready() {
  const db = await connect(), { data, error } = await db.auth.getSession();
  if (error?.name === 'AuthRetryableFetchError') throw error; // no connection, which says nothing about the password
  if (!data.session) throw new NeedsPassword(); return db;
}
export const signedIn = () => ready().then(() => true, e => { if (e instanceof NeedsPassword) return false; throw e; });
/** Signs in to the login the group shares. False when the password is wrong. */
export async function unlock(password: string) {
  const { error } = await (await connect()).auth.signInWithPassword({ email: LOGIN!, password });
  if (error && error.code !== 'invalid_credentials') throw error; return !error;
}

export const supabase: Backend = {
  async call(fn, args) {
    const db = await ready(), { data, error } = await db.rpc(fn, args);
    if (error) throw error.code === 'LG404' ? new TripGone() : error;
    return data;
  },
  watch(id, onSignal) {
    let stop = () => {}, stopped = false;
    const look = () => { if (!document.hidden) onSignal(); };
    document.addEventListener('visibilitychange', look); addEventListener('online', look);
    ready().then(db => {
      if (stopped) return;
      const channel = db.channel(`trip-${id}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trips', filter: `id=eq.${id}` }, p => onSignal((p.new as { rev: number }).rev))
        // Also runs after a dropped connection comes back, to catch up on what was missed.
        .subscribe(status => { if (status === 'SUBSCRIBED') onSignal(); });
      stop = () => void db.removeChannel(channel);
    }).catch(e => console.error(e));
    return () => { stopped = true; document.removeEventListener('visibilitychange', look); removeEventListener('online', look); stop(); };
  },
};
