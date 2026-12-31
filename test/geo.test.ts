// Checks place search and the region against the real files in public/data.
import { beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { estimate } from '@/lib/estimate';
import { barangaySizes, inRegion, nameAt, searchPlaces } from '@/lib/geo';

beforeAll(() => { globalThis.fetch = async u => new Response(readFileSync(`public${u}`)); });
const names = async (...a: Parameters<typeof searchPlaces>) => (await searchPlaces(...a)).map(p => p.name);

test('search: landmarks come before barangays, accents do not matter, one letter is too few', async () => {
  assert.equal((await names('alona'))[0], 'Alona Beach'); assert.equal((await names('osmena peak'))[0], 'Osmeña Peak');
  assert.deepEqual(await names('a'), []); assert.ok((await names('san')).length <= 6);
});
test('search: the group\'s own places come first', async () => {
  const [first] = await searchPlaces('alona', null, [{ id: 'x', name: 'Alona house', place: 'Tawala', lat: 9.55, lng: 123.77, km: .5, url: '', notes: '' }]);
  assert.equal(first.name, 'Alona house'); assert.equal(first.own, true);
});
test('region: land and nearby water are in, Negros and open sea are out', async () => {
  assert.equal(await inRegion(10.3303, 123.9067), true, 'Cebu IT Park'); assert.equal(await inRegion(9.5487, 123.7735), true, 'Alona Beach');
  assert.equal(await inRegion(9.3, 123.3), false, 'Dumaguete'); assert.equal(await inRegion(14.6, 121), false, 'Manila');
});
test('a point is named after its barangay, and the sea has no name', async () => {
  assert.match(await nameAt(10.3303, 123.9067), /, Cebu City$/); assert.equal(await nameAt(9.43, 124.3), '');
});
test('every barangay has a radius', async () => {
  const all = [...(await barangaySizes()).values()]; assert.ok(all.length > 2000); assert.ok(all.every(r => r >= .25));
});
test('an estimate that lands in the sea moves to land inside its circle', async () => {
  const [p] = await estimate('2 km south of Alona Beach'); assert.match(p.why, /^About 2 km south of Alona Beach$/);
  const [q] = await estimate('20 min drive north of Anda Beach'); assert.notEqual(await nameAt(q.lat, q.lng), '');
});
