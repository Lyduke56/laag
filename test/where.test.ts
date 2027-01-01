// Where the trip is: what the map frames, and where the group sleeps.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { BUILDINGS } from '@/lib/buildings';
import { emptyState } from '@/lib/clean';
import { sleepable } from '@/lib/plan';
import { HOME, REGION, SPOTS } from '@/lib/region';
import { frame, located, mapped, openNights, sleeps, unmarked, type Ui } from '@/lib/selectors';
import type { OpenTrip, Spot, Stop } from '@/lib/types';

const CONDO = { lat: 10.2905, lng: 123.964 }, ALONA = { lat: 9.5487, lng: 123.7735 };
const spot = (name: string, x: Partial<Spot> = {}): Spot => ({ id: name, name, place: 'Lapu-Lapu City', km: 0, url: '', notes: '', ...CONDO, ...x });
const stop = (id: string, x: Partial<Stop> = {}): Stop => ({ id, title: id, cat: 'activity', date: '2027-01-06', start: '', end: '', place: '', lat: null, lng: null, km: 0, cost: 0, booked: false, notes: '', ...x });
const trip = (x: Partial<OpenTrip> = {}, t: Partial<OpenTrip['trip']> = {}): OpenTrip => ({ ...emptyState(), ...x, trip: { name: 'Condo', start: '2027-01-06', end: '2027-01-09', budget: 0, place: '', lat: null, lng: null, sample: false, ...t } });

test('the map frames the one place a trip is about, up close', () => {
  const only = trip({ spots: [spot('Saekyung 956 Condominium')] });
  assert.deepEqual(frame(only, []), { at: [[CONDO.lat, CONDO.lng]], zoom: 14 }); assert.ok(located(only));
  assert.deepEqual(frame(trip({}, CONDO), []), { at: [[CONDO.lat, CONDO.lng]], zoom: 13 });
  assert.deepEqual(frame(trip(), []).at, [], 'nowhere yet: the whole region'); assert.ok(!located(trip())); assert.equal(HOME.length, 2);
});
test('an estimated place is framed with its whole circle', () => {
  const [[s, w], [n, e]] = frame(trip({ spots: [spot('House', { km: 2 })] }), []).at; assert.ok(n > CONDO.lat && s < CONDO.lat && w < CONDO.lng && e > CONDO.lng);
});
test('activities lead, and the trip place joins when it is close by', () => {
  const S = trip({ spots: [spot('Condo')] }), near = stop('Dinner', { lat: 10.3, lng: 123.97 }), far = stop('Beach', ALONA);
  assert.equal(frame(S, [near]).at.length, 2); assert.deepEqual(frame(S, [far]).at, [[ALONA.lat, ALONA.lng]]); assert.equal(frame(S, [stop('Videoke')]).at.length, 1);
});
test('the trip place is marked only when nothing else marks it', () => {
  assert.equal(unmarked(trip({}, { ...ALONA, place: 'Alona Beach, Panglao, Bohol' })), null, 'a landmark is there');
  assert.equal(unmarked(trip({ spots: [spot('Condo')] }, CONDO)), null, 'their own place is there'); assert.equal(unmarked(trip()), null);
  assert.deepEqual(unmarked(trip({}, { ...CONDO, place: 'Looc, Lapu-Lapu City' })), { name: 'Looc', area: 'Lapu-Lapu City', ...CONDO });
});

test('a condo they added is where they sleep, until the plan says otherwise', () => {
  const S = trip({ spots: [spot('Lechon market'), spot('Saekyung 956 Condominium')] }), [s, ...rest] = sleeps(S);
  assert.deepEqual([s.name, s.from, s.to, rest.length, openNights(S)], ['Saekyung 956 Condominium', '2027-01-06', '2027-01-09', 0, []]);
  const planned = { ...S, stops: [stop('b', { title: 'Check in: Beach hut', cat: 'stay', date: '2027-01-08' }), stop('a', { title: 'Check in at Villa Rosa', cat: 'stay', date: '2027-01-07' }), stop('c', { title: 'Check out', cat: 'stay', date: '2027-01-09' })] };
  assert.deepEqual(sleeps(planned).map(x => [x.name, x.from, x.to]), [['Villa Rosa', '2027-01-07', '2027-01-08'], ['Beach hut', '2027-01-08', '2027-01-09']]);
  const plain = { ...S, stops: [stop('a', { title: 'Check in', cat: 'stay', ...CONDO })] }; assert.equal(sleeps(plain)[0].name, 'Lechon market', 'named after the place they added there');
  assert.deepEqual(openNights(planned), ['2027-01-06']); assert.deepEqual(mapped(planned, { tab: 'stays', day: 'all', sel: '', cal: 'hours' } as Ui).map(x => x.id), ['a', 'b']);
});
test('a place to eat or see is not taken for a place to sleep', () => {
  const S = trip({ spots: [spot('Tita\'s carinderia')] }); assert.deepEqual(sleeps(S), []); assert.equal(openNights(S).length, 3);
  assert.deepEqual(['Saekyung 956 Condominium', "Tita Baby's beach house", 'Blue Villa', 'Coffee house', 'Night market', 'Temple of Leah'].map(sleepable), [true, true, true, false, false, false]);
  assert.equal(sleeps(trip({ spots: [spot('Saekyung')] }, CONDO)).length, 1, 'the place the trip is named for');
});
test('every landmark and building sits inside the region', () => { for (const [n, a, o] of [...SPOTS.map(s => [s[0], s[2], s[3]] as const), ...BUILDINGS.map(b => [b.name, b.lat, b.lng] as const)]) assert.ok(a > REGION.south && a < REGION.north && o > REGION.west && o < REGION.east, n); });
