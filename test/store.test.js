// Pins down how both storage adapters behave today, so a new backend can be held to the same contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, COLLS } from '../js/store.js';

const KEY = 'group-trip-planner', trip = { name: 'T', start: '2027-02-05', end: '2027-02-07' };
const tick = () => new Promise(r => setImmediate(r));
globalThis.window = globalThis;
globalThis.addEventListener = () => {};

async function local(saved) {
  delete globalThis.claude;
  const disk = new Map(saved ? [[KEY, JSON.stringify(saved)]] : []), seen = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v) } });
  const store = await openStore(s => seen.push(s), e => { throw e; });
  await tick();
  return { store, last: () => seen.at(-1), disk: () => JSON.parse(disk.get(KEY)) };
}

test('local: starts empty and reports it', async () => {
  const { store, last } = await local();
  assert.equal(store.mode, 'local'); assert.equal(last().trip, null);
  for (const c of COLLS) assert.deepEqual(last()[c], []);
});
test('local: put adds then replaces, del removes, and each is written to disk', async () => {
  const { store, last, disk } = await local();
  await store.put('people', { id: 'a', name: 'Ana' }); await store.put('people', { id: 'a', name: 'Anna' }); await store.put('people', { id: 'b', name: 'Ben' });
  assert.deepEqual(last().people.map(p => p.name), ['Anna', 'Ben']); assert.deepEqual(disk().people, last().people);
  await store.del('people', 'a'); assert.deepEqual(last().people.map(p => p.id), ['b']);
});
test('local: replaceAll clears whatever it is not given', async () => {
  const { store, last } = await local({ trip, people: [{ id: 'a', name: 'Ana' }] });
  assert.equal(last().trip.name, 'T'); assert.equal(last().people.length, 1);
  await store.replaceAll({ trip: null }); assert.equal(last().trip, null); assert.deepEqual(last().people, []);
});
test('local: damaged saved data is cleaned on load, not trusted', async () => {
  const { last } = await local({ trip, stops: [{ id: 's', title: 'No date' }, { id: 'ok', title: 'Fine', date: '2027-02-05', cost: -5 }], spots: [{ id: 'x', name: 'No pin' }] });
  assert.deepEqual(last().stops.map(s => [s.id, s.cost]), [['ok', 0]]); assert.deepEqual(last().spots, []);
});

test('local: when the browser refuses to save, the caller is told and nothing changes', async () => {
  const { store, last } = await local({ trip, people: [{ id: 'a', name: 'Ana' }] });
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  await assert.rejects(store.put('people', { id: 'b', name: 'Ben' })); await assert.rejects(store.del('people', 'a')); await assert.rejects(store.setTrip(null));
  assert.equal(last().trip.name, 'T'); assert.deepEqual(last().people.map(p => p.id), ['a']);
});

async function shared() {
  const listen = {}, log = [], seen = [];
  const ref = path => ({ onSnapshot: f => { listen[path] = f; }, set: async v => { await tick(); log.push(['set', path, v]); }, delete: async () => { await tick(); log.push(['delete', path]); } });
  globalThis.claude = { use: async () => ({ doc: ref, collection: ref }) };
  const store = await openStore(s => seen.push(s), e => { throw e; }, () => {}), docs = list => ({ docs: list.map(d => ({ id: d.id, data: () => d })), metadata: { fromCache: false } });
  // openStore holds a 10 s timer until every collection has answered.
  const fill = (people = []) => { listen['trip/main']({ exists: true, data: () => trip }); for (const c of COLLS) listen[c](docs(c === 'people' ? people : [])); };
  return { store, listen, log, seen, fill, docs };
}
test('shared: nothing shows until the trip and every collection have answered', async () => {
  const { store, listen, seen, docs, fill } = await shared();
  assert.equal(store.mode, 'shared');
  listen['trip/main']({ exists: true, data: () => trip }); for (const c of COLLS.slice(0, -1)) listen[c](docs([]));
  assert.equal(seen.length, 0);
  listen[COLLS.at(-1)]({ docs: [], metadata: { fromCache: true } }); assert.equal(seen.length, 0, 'an empty cache is not an answer');
  fill(); assert.equal(seen.at(-1).trip.name, 'T');
});
test('shared: writes to one document land in the order they were made', async () => {
  const { store, log, fill } = await shared(); fill();
  await Promise.all([store.put('people', { id: 'a', n: 1 }), store.put('people', { id: 'a', n: 2 }), store.del('people', 'a')]);
  assert.deepEqual(log.map(([op, , v]) => [op, v?.n]), [['set', 1], ['set', 2], ['delete', undefined]]);
});
test('shared: replaceAll writes the trip last, so nobody sees a half-restored one', async () => {
  const { store, log, fill } = await shared(); fill([{ id: 'old', name: 'Old' }]);
  await store.replaceAll({ trip, people: [{ id: 'new', name: 'New' }] });
  assert.deepEqual(log.map(([op, path]) => `${op} ${path}`), ['delete people/old', 'set people/new', 'set trip/main']);
});
