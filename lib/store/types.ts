import type { CollectionName, Collections, Trip, TripState } from '../types';

/**
 * Where a trip is saved. The app uses nothing else, so a shared database only has to provide this.
 * Every write rejects if it was not saved, and `onChange` reports the new state after each one, whoever made it.
 */
export interface Store {
  mode: 'local' | 'shared';
  /** Creates or replaces one item. */
  put<C extends CollectionName>(collection: C, item: Collections[C]): Promise<void>;
  del(collection: CollectionName, id: string): Promise<void>;
  setTrip(trip: Trip | null): Promise<void>;
  /** Swaps everything at once: a restored backup, the sample, or an empty trip. */
  replaceAll(next: TripState): Promise<void>;
  /** Moves many activities together, so a trip's dates never change halfway. */
  update(change: (state: TripState) => TripState): Promise<void>;
  close(): void;
}
export type OpenStore = (onChange: (state: TripState) => void) => Store;
