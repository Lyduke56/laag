// Saves the trip in a database the whole group shares. Knows the functions in supabase/migrations, but not Supabase itself.
import { cleanState, COLLECTIONS } from '../clean';
import type { CollectionName, Trip, TripState } from '../types';
import type { Store } from './types';

type Item = { kind: CollectionName; id: string; data: unknown };
/** A whole shared trip, as every database function answers. */
export type Snapshot = { id: string; token: string; rev: number; trip: unknown; items: Item[] };
export interface Backend {
  /** Calls a database function. Rejects with `TripGone` when the trip does not exist. */
  call(fn: string, args: Record<string, unknown>): Promise<unknown>;
  /** Calls back when the trip may have changed, with its revision if known. Returns a way to stop. */
  watch(tripId: string, onSignal: (rev?: number) => void): () => void;
}
export class TripGone extends Error { constructor() { super('No such trip'); this.name = 'TripGone'; } }

/** The trip in a snapshot, cleaned like anything else that comes from outside. */
export function readSnapshot(s: Snapshot): TripState {
  const all: Record<string, unknown> = { trip: s.trip };
  for (const c of COLLECTIONS) all[c] = s.items.filter(x => x.kind === c).map(x => ({ ...(x.data as object), id: x.id }));
  return cleanState(all);
}
export const isSnapshot = (v: unknown): v is Snapshot => { const s = v as Snapshot | null; return !!s && typeof s.id === 'string' && typeof s.token === 'string' && typeof s.rev === 'number' && Array.isArray(s.items) && !!readSnapshot(s).trip; };
function snapshot(v: unknown) { if (!isSnapshot(v)) throw new Error('The database sent something unexpected'); return v; }

const flat = (s: TripState) => new Map(COLLECTIONS.flatMap(c => s[c].map((x): [string, Item] => [`${c}/${x.id}`, { kind: c, id: x.id, data: x }])));
/** A shared trip is the group's own, even if it began as the sample. */
const own = (t: Trip): Trip => ({ ...t, sample: false });
/** What has to be written to turn one state into another, so that changes others made elsewhere survive. */
export function diff(from: TripState, to: TripState & { trip: Trip }) {
  const a = flat(from), b = flat(to), same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y), trip = own(to.trip);
  return {
    p_data: same(from.trip, trip) ? null : trip,
    p_put: [...b].filter(([k, x]) => !same(a.get(k)?.data, x.data)).map(([, x]) => x),
    p_del: [...a].filter(([k]) => !b.has(k)).map(([, { kind, id }]) => ({ kind, id })),
  };
}

export const joinTrip = async (db: Backend, token: string) => snapshot(await db.call('join_trip', { p_token: token }));
export const createTrip = async (db: Backend, S: TripState & { trip: Trip }) => snapshot(await db.call('create_trip', { p_data: own(S.trip), p_items: [...flat(S).values()] }));

type Options = { onChange: (state: TripState) => void; /** Each newer version of the trip, to keep for when there is no signal. */ onSnapshot?: (s: Snapshot) => void; /** Someone deleted the trip. */ onGone: () => void };
export type SharedStore = Store & { /** Takes in a snapshot that arrived another way. */ take(s: Snapshot): void };

export function openSharedStore(db: Backend, first: Snapshot, { onChange, onSnapshot, onGone }: Options): SharedStore {
  let now = first, state = readSnapshot(first), closed = false, loading = false, again = false, last: Promise<unknown> = Promise.resolve();
  const take = (s: Snapshot, force = false) => {
    // Answers can arrive out of order; an older one never replaces a newer one.
    if (closed || (!force && s.rev <= now.rev)) return;
    now = s; state = readSnapshot(s); onSnapshot?.(s); onChange(state);
  };
  async function refresh(rev?: number) {
    if (closed || (rev !== undefined && rev <= now.rev)) return;
    if (loading) { again = true; return; }
    loading = true;
    try { take(snapshot(await db.call('load_trip', { p_trip: now.id }))); }
    catch (e) { if (e instanceof TripGone && !closed) onGone(); /* otherwise keep showing what we have */ }
    finally { loading = false; if (again) { again = false; void refresh(); } }
  }
  /** One write at a time, each worked out from the result of the one before. */
  const queue = (job: () => Promise<void>) => {
    const run = last.then(job); last = run.catch(() => {});
    // After a failure it is not known whether the change got there.
    run.catch(() => void refresh()); return run;
  };
  const change = (to: (s: TripState) => TripState) => queue(async () => {
    const next = to(state);
    if (!next.trip) throw new Error('A shared trip is deleted in the database, not from the app');
    const d = diff(state, { ...next, trip: next.trip }); if (!d.p_data && !d.p_put.length && !d.p_del.length) return;
    take(snapshot(await db.call('save_trip', { p_trip: now.id, ...d })));
  });
  take(first, true);
  const stop = db.watch(first.id, rev => void refresh(rev));
  return {
    mode: 'shared', invite: first.token, take,
    put: (c, item) => change(s => ({ ...s, [c]: [...s[c].filter(x => x.id !== item.id), item] })),
    del: (c, id) => change(s => ({ ...s, [c]: (s[c] as { id: string }[]).filter(x => x.id !== id) })),
    vote: (stay, person, on) => queue(async () => take(snapshot(await db.call('vote', { p_trip: now.id, p_stay: stay, p_person: person, p_on: on })))),
    setTrip: trip => change(s => ({ ...s, trip })),
    replaceAll: next => change(() => next),
    update: change,
    close: () => { closed = true; stop(); },
  };
}

