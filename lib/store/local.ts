// Saves the trip in this browser only. Other tabs of the same browser follow along.
import { cleanState, emptyState } from '../clean';
import type { TripState } from '../types';
import { withVote, type OpenStore } from './types';

// The same key and shape as version 0.6, so a trip saved there still opens when the address has not changed.
export const KEY = 'group-trip-planner';

/** Forgets the trip kept here, once the shared copy has taken its place. */
export const forgetLocal = () => { try { localStorage.removeItem(KEY); } catch { /* storage is blocked */ } };
function parse(raw: string | null): TripState {
  try { return raw ? cleanState(JSON.parse(raw)) : emptyState(); } catch { return emptyState(); }
}
function read(): TripState {
  try { return parse(localStorage.getItem(KEY)); } catch { return emptyState(); /* storage is blocked */ }
}

/** The name of the trip kept here, if there is one. */
export const localTripName = () => read().trip?.name;

export const openLocalStore: OpenStore = onChange => {
  let state = read();
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { state = parse(e.newValue); onChange(state); } };
  window.addEventListener('storage', onStorage);
  // Write first: when the browser refuses, the caller gets the error and nothing on screen pretends to be saved.
  const save = async (next: TripState) => { localStorage.setItem(KEY, JSON.stringify(next)); state = next; onChange(state); };
  onChange(state);
  return {
    mode: 'local', invite: null,
    put: (c, item) => save({ ...state, [c]: [...state[c].filter(x => x.id !== item.id), item] }),
    del: (c, id) => save({ ...state, [c]: (state[c] as { id: string }[]).filter(x => x.id !== id) }),
    vote: (stay, person, on) => save(withVote(state, stay, person, on)),
    setTrip: trip => save({ ...state, trip }),
    replaceAll: save,
    update: async change => save(change(state)),
    close: () => window.removeEventListener('storage', onStorage),
  };
};
