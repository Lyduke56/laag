/** A point with coordinates that are known to be there. */
export type Point = { lat: number; lng: number };
/** Coordinates that may be missing, as stored on anything a person can pin. */
export type MaybePoint = { lat: number | null; lng: number | null };

export type Category = 'travel' | 'stay' | 'food' | 'sight' | 'activity' | 'shop' | 'other';
export type StayKind = 'tower' | 'beach' | 'house';

/** Dates are local "YYYY-MM-DD" text and times are "HH:MM", or '' when unknown. */
export type Trip = MaybePoint & { name: string; start: string; end: string; budget: number; place: string; sample: boolean };
export type Person = { id: string; name: string };
/** `km` on anything pinned is how far off the pin may be; 0 means a person placed it. */
export type Stop = MaybePoint & {
  id: string; title: string; cat: Category; date: string; start: string; end: string; place: string; km: number;
  cost: number; booked: boolean; notes: string;
};
/** `partial` payments leave the rest of a stop's cost to pay. `transfer` is one person paying another back. */
export type Expense = {
  id: string; title: string; cat: Category; amount: number; date: string; payer: string; split: string[]; stopId: string;
  partial: boolean; transfer: boolean;
};
/** A place the group added to the map. It always has a pin. */
export type Spot = Point & { id: string; name: string; place: string; km: number; url: string; notes: string };
/** A saved place to stay. `ref` points at a building in stays.ts; without it, someone typed this one in. */
export type Stay = MaybePoint & {
  id: string; ref: string; name: string; url: string; price: number; place: string; km: number; kind: StayKind; votes: string[];
};

export type Collections = { people: Person; stops: Stop; expenses: Expense; stays: Stay; spots: Spot };
export type CollectionName = keyof Collections;
export type TripState = { trip: Trip | null } & { [C in CollectionName]: Collections[C][] };
/** The state once a trip exists, which is what every tab works with. */
export type OpenTrip = TripState & { trip: Trip };

export type Tab = 'plan' | 'calendar' | 'stays' | 'budget' | 'group';
export type StayFilter = 'all' | StayKind | 'cheap' | 'air' | 'saved';
/** A search for somewhere to sleep. */
export type StayQuery = Point & {
  name: string; area: string; in: string; nights: number; guests: number; size: number; radius: number; kind: StayFilter;
};
/** An answer from place search. `km` marks an estimate; `est` one made from the words alone; `own` the group's places. */
export type Place = Point & {
  name: string; area: string; k?: string; km?: number; own?: boolean; est?: boolean; by?: string; url?: string; note?: string;
};
