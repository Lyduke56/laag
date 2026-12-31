// The contract every storage backend has to meet, checked on the one that saves in the browser.
import { beforeEach, test } from 'vitest';
import assert from 'node:assert/strict';
import { emptyState } from '@/lib/clean';
import { KEY, openLocalStore } from '@/lib/store/local';
import type { TripState } from '@/lib/types';

const trip = { name: 'T', start: '2027-02-05', end: '2027-02-07', budget: 0, place: '', lat: null, lng: null, sample: false };
let disk: Map<string, string>, listeners: ((e: Partial<StorageEvent>) => void)[], full: boolean;
beforeEach(() => {
  disk = new Map(); listeners = []; full = false;
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('QuotaExceededError'); disk.set(k, v); } },
    window: { addEventListener: (_: string, f: typeof listeners[0]) => listeners.push(f), removeEventListener: (_: string, f: typeof listeners[0]) => { listeners = listeners.filter(x => x !== f); } },
  });
});
function open(saved?: unknown) {
  if (saved) disk.set(KEY, JSON.stringify(saved));
  const seen: TripState[] = [], store = openLocalStore(s => seen.push(s));
  return { store, last: () => seen.at(-1)!, saved: () => JSON.parse(disk.get(KEY)!) };
}

test('starts empty and reports it', () => assert.deepEqual(open().last(), emptyState()));
test('put adds then replaces, del removes, and each is written to disk', async () => {
  const { store, last, saved } = open();
  await store.put('people', { id: 'a', name: 'Ana' }); await store.put('people', { id: 'a', name: 'Anna' }); await store.put('people', { id: 'b', name: 'Ben' });
  assert.deepEqual(last().people.map(p => p.name), ['Anna', 'Ben']); assert.deepEqual(saved(), last());
  await store.del('people', 'a'); assert.deepEqual(last().people.map(p => p.id), ['b']);
});
test('replaceAll and update change everything in one write', async () => {
  const { store, last, saved } = open({ trip, people: [{ id: 'a', name: 'Ana' }] });
  assert.equal(last().trip?.name, 'T');
  await store.update(s => ({ ...s, trip: { ...trip, name: 'U' }, people: [...s.people, { id: 'b', name: 'Ben' }] }));
  assert.deepEqual([saved().trip.name, saved().people.length], ['U', 2]);
  await store.replaceAll(emptyState()); assert.deepEqual(last(), emptyState());
});
test('damaged saved data is cleaned on load, not trusted', () => {
  const { last } = open({ trip, stops: [{ id: 's', title: 'No date' }, { id: 'ok', title: 'Fine', date: '2027-02-05', cost: -5 }, null, 7], spots: [{ id: 'x', name: 'No pin' }], people: 'nobody' });
  assert.deepEqual(last().stops.map(s => [s.id, s.cost]), [['ok', 0]]); assert.deepEqual([last().spots, last().people], [[], []]);
  disk.set(KEY, '{broken'); assert.deepEqual(open().last(), emptyState());
});
test('when the browser refuses to save, the caller is told and nothing changes', async () => {
  const { store, last } = open({ trip, people: [{ id: 'a', name: 'Ana' }] }); full = true;
  await assert.rejects(store.put('people', { id: 'b', name: 'Ben' })); await assert.rejects(store.del('people', 'a')); await assert.rejects(store.setTrip(null)); await assert.rejects(store.update(() => emptyState()));
  assert.equal(last().trip?.name, 'T'); assert.deepEqual(last().people.map(p => p.id), ['a']);
});
test('a change in another tab shows here, until the store is closed', () => {
  const { store, last } = open(); listeners[0]({ key: KEY, newValue: JSON.stringify({ trip }) }); assert.equal(last().trip?.name, 'T');
  listeners[0]({ key: null, newValue: null }); assert.equal(last().trip, null);
  store.close(); assert.equal(listeners.length, 0);
});
