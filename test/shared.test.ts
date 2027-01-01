// Shared trips, from the store down to the database rules, on a real Postgres.
import { afterAll, beforeAll, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { emptyState } from '@/lib/clean';
import { sampleTrip } from '@/lib/sample';
import { createTrip, diff, joinTrip, openSharedStore, readSnapshot, TripGone, type Backend, type Snapshot } from '@/lib/store/shared';
import type { TripState } from '@/lib/types';
import { PGlite } from '@electric-sql/pglite';
import { migrations, openDb, SUPABASE } from './support/db';

let db: Awaited<ReturnType<typeof openDb>>, friend: string, eve: string, shared: Snapshot;
beforeAll(async () => { db = await openDb(); friend = db.friend; eve = await db.user(); }, 30_000);
afterAll(() => db.pg.close());
// Trips from before still hold saved places with votes, and keep them.
const sample = { ...sampleTrip('2027-02-05'), stays: [{ id: 'b-oceancrest', ref: 'oceancrest', name: 'Royal Oceancrest Panglao 1', url: '', price: 0, place: 'Dauis, Panglao Island', lat: 9.59, lng: 123.8245, km: 0, kind: 'beach' as const, votes: ['p1', 'p3'] }] };
beforeEach(async () => { await db.pg.exec('delete from public.trips'); shared = await createTrip(db.backend(friend), sample); });

function open(first: Snapshot, backend: Backend) {
  const seen: TripState[] = [], onGone = vi.fn(), store = openSharedStore(backend, first, { onChange: s => seen.push(s), onGone });
  return { store, onGone, last: () => seen.at(-1)! };
}
const both = async () => ({ a: open(shared, db.backend(friend)), b: open(await joinTrip(db.backend(friend), shared.token), db.backend(friend)) });
const refused = (p: Promise<unknown>, code: string) => assert.rejects(p, (e: { code?: string }) => e.code === code);

test('sharing keeps everything, in the same order, and the sample becomes their own', () => {
  assert.deepEqual(readSnapshot(shared), { ...sample, trip: { ...sample.trip, sample: false } });
  assert.match(shared.token, /^[0-9a-f]{32}$/);
});
test('a friend with the link joins, and both see each other\'s changes', async () => {
  const { a, b } = await both(); assert.equal(b.store.invite, shared.token);
  await b.store.put('people', { id: 'eli', name: 'Eli' }); await vi.waitFor(() => assert.equal(a.last().people.at(-1)?.name, 'Eli'));
  await a.store.del('stops', 's7'); await vi.waitFor(() => assert.ok(!b.last().stops.some(s => s.id === 's7')));
  await a.store.put('people', { id: 'p1', name: 'Anna' }); assert.deepEqual(a.last().people.map(p => p.name), ['Anna', 'Ben', 'Carlo', 'Dee', 'Eli'], 'an edit keeps its place');
});
test('people working from an old copy do not undo each other', async () => {
  // Neither hears about the other: no live updates at all.
  const deaf = (b: Backend): Backend => ({ ...b, watch: () => () => {} });
  const a = open(shared, deaf(db.backend(friend))), b = open(await joinTrip(db.backend(friend), shared.token), deaf(db.backend(friend)));
  await a.store.vote('b-oceancrest', 'p2', true); await b.store.vote('b-oceancrest', 'p4', true); await a.store.vote('b-oceancrest', 'p1', false);
  assert.deepEqual(a.last().stays[0].votes, ['p3', 'p2', 'p4']);
  // Ben edits the place while his copy still shows Ana's old vote, and moves the dates while she adds an activity.
  await b.store.put('stays', { ...b.last().stays[0], price: 1234 });
  assert.deepEqual([b.last().stays[0].price, b.last().stays[0].votes], [1234, ['p3', 'p2', 'p4']]);
  await a.store.put('stops', { ...sample.stops[0], id: 'new' });
  await b.store.update(s => ({ ...s, trip: { ...s.trip!, name: 'Later' } }));
  assert.ok(b.last().stops.some(s => s.id === 'new')); assert.equal(b.last().trip?.name, 'Later');
});
test('votes cast at the same moment all count, and voting twice counts once', async () => {
  const { a, b } = await both();
  await Promise.all([a.store.vote('b-oceancrest', 'p2', true), b.store.vote('b-oceancrest', 'p4', true), b.store.vote('b-oceancrest', 'p4', true)]);
  await vi.waitFor(() => assert.deepEqual([...a.last().stays[0].votes].sort(), ['p1', 'p2', 'p3', 'p4']));
});
test('removing a place and undoing that brings its votes back', async () => {
  const { a } = await both(), s = a.last().stays[0]; await a.store.del('stays', s.id); assert.equal(a.last().stays.length, 0);
  await a.store.put('stays', s); assert.deepEqual(a.last().stays, [s]);
});
test('a save that is refused changes nothing at all, and the next one works', async () => {
  const { a } = await both(), before = a.last();
  await refused(a.store.update(s => ({ ...s, trip: { ...s.trip!, name: 'Half' }, stops: [], people: [...s.people, { id: 'not ok!', name: 'X' }] })), '23514');
  assert.deepEqual(readSnapshot(await db.backend(friend).call('load_trip', { p_trip: shared.id }) as Snapshot), before);
  await a.store.put('people', { id: 'ok', name: 'Ok' }); assert.equal(a.last().people.length, 5);
});
test('an account made later, or none at all, can do nothing even with the link', async () => {
  for (const [user, code] of [[eve, 'LG401'], [null, '42501']] as const) {
    const x = db.backend(user), trip = { p_trip: shared.id };
    await refused(joinTrip(x, shared.token), code); await refused(createTrip(x, sample), code); await refused(x.call('load_trip', trip), code); await refused(x.call('save_trip', trip), code);
    await refused(x.call('vote', { ...trip, p_stay: 'b-oceancrest', p_person: 'p1', p_on: false }), code);
  }
  assert.deepEqual(await db.as(eve, 'select * from public.trips'), []);
});
test('the shared login cannot go around the functions, delete a trip or let others in', async () => {
  assert.equal((await db.as(friend, 'select id from public.trips')).length, 1, 'it can see trip rows, which live updates need');
  for (const user of [friend, eve, null]) for (const sql of [
    'select * from public.trip_items', 'delete from public.trip_items', `update public.trips set data = '{}'`, 'delete from public.trips', 'truncate public.trips cascade',
    'select * from private.friends', `insert into private.friends values ('${eve}')`, `select private.snapshot('${shared.id}')`, `select private.put_items('${shared.id}', '[]')`,
  ]) await refused(db.as(user, sql), '42501');
});
test('the app cannot delete a shared trip; once it is deleted in the database, pages are told', async () => {
  const { a } = await both(); await assert.rejects(a.store.replaceAll(emptyState()), /not from the app/); assert.ok(a.last().trip);
  await db.pg.exec('delete from public.trips'); assert.deepEqual((await db.pg.query('select * from public.trip_items')).rows, []);
  await assert.rejects(a.store.put('people', { id: 'z', name: 'Z' }), TripGone); await assert.rejects(a.store.vote('b-oceancrest', 'p1', true), TripGone); await vi.waitFor(() => assert.ok(a.onGone.mock.calls.length));
  await assert.rejects(joinTrip(db.backend(friend), shared.token), TripGone);
});
test('the migration stops, changing nothing, until the shared login exists', async () => {
  const pg = new PGlite(); await pg.exec(SUPABASE);
  await assert.rejects(pg.exec(migrations()[0]), /Create the shared login/);
  await pg.exec('insert into auth.users values (gen_random_uuid())'); await pg.exec(migrations()[0]); await pg.close();
}, 30_000);
test('restoring a backup replaces the shared trip', async () => {
  const { a, b } = await both(), next = { ...sampleTrip('2027-03-05'), people: [{ id: 'p9', name: 'New' }], expenses: [] };
  await a.store.replaceAll(next); await vi.waitFor(() => assert.deepEqual(b.last(), { ...next, trip: { ...next.trip, sample: false } }));
});
test('there are limits on what can be stored', async () => {
  const { a } = await both(), many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, name: 'N' }));
  await refused(a.store.update(s => ({ ...s, people: many(2001) })), 'LG400');
  await refused(db.backend(friend).call('save_trip', { p_trip: shared.id, p_put: [{ kind: 'stops', id: 'big', data: { notes: 'x'.repeat(17_000) } }] }), '23514');
  await refused(db.backend(friend).call('save_trip', { p_trip: shared.id, p_put: [{ kind: 'secrets', id: 'x', data: {} }] }), '23514');
  await db.pg.exec(`insert into public.trips (data) select '{}' from generate_series(1, 199)`);
  await refused(createTrip(db.backend(friend), sample), 'LG400');
});
test('only what changed is sent', () => {
  const to = { ...sample, stops: sample.stops.slice(1).map(s => s.id === 's3' ? { ...s, cost: 5 } : s) }, d = diff({ ...sample, trip: { ...sample.trip, sample: false } }, to);
  assert.deepEqual([d.p_data, d.p_put.map(x => x.id), d.p_del], [null, ['s3'], [{ kind: 'stops', id: 's1' }]]);
});
