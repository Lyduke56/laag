import type { CollectionName, Collections, Trip, TripState } from '../types';

/**
 * Where a trip is saved: this browser (local.ts) or a database the group shares (shared.ts). The app uses nothing else.
 * Every write rejects if it was not saved, and `onChange` reports the new state after each one, whoever made it.
 */
export interface Store {
  mode: 'local' | 'shared';
  /** The secret in the invite link, when the trip is shared. */
  invite: string | null;
  /** Creates or replaces one item. Votes on a place that is already saved change only through `vote`. */
  put<C extends CollectionName>(collection: C, item: Collections[C]): Promise<void>;
  del(collection: CollectionName, id: string): Promise<void>;
  /** Adds or removes one person's vote, without touching votes others cast meanwhile. */
  vote(stayId: string, personId: string, on: boolean): Promise<void>;
  setTrip(trip: Trip | null): Promise<void>;
  /** Swaps everything at once: a restored backup, the sample, or an empty trip. */
  replaceAll(next: TripState): Promise<void>;
  /** Moves many activities together, so a trip's dates never change halfway. */
  update(change: (state: TripState) => TripState): Promise<void>;
  close(): void;
}
export type OpenStore = (onChange: (state: TripState) => void) => Store;

/** One person's vote on or off a place, and everything else as it was. */
export const withVote = (s: TripState, stayId: string, personId: string, on: boolean): TripState =>
  ({ ...s, stays: s.stays.map(x => x.id === stayId ? { ...x, votes: [...x.votes.filter(v => v !== personId), ...(on ? [personId] : [])] } : x) });
