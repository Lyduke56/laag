// Pins down place search and the region checks against the real files in data/, before geo.js moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { searchPlaces, inRegion, nameAt, barangaySizes } from '../js/geo.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
vm.runInThisContext(read('vendor/topojson-client.min.js'));
globalThis.fetch = async u => ({ ok: true, json: async () => JSON.parse(read(u)) });
const names = async (...a) => (await searchPlaces(...a)).map(p => p.name);

test('search: landmarks come before barangays, accents do not matter, one letter is too few', async () => {
  assert.equal((await names('alona'))[0], 'Alona Beach'); assert.equal((await names('osmena peak'))[0], 'Osmeña Peak');
  assert.deepEqual(await names('a'), []); assert.ok((await names('san')).length <= 6);
});
test('search: the group\'s own places come first', async () => {
  const own = [{ name: 'Alona house', place: 'Tawala', lat: 9.55, lng: 123.77, km: .5 }], [first] = await searchPlaces('alona', null, own);
  assert.equal(first.name, 'Alona house'); assert.equal(first.own, true);
});
test('region: land and nearby water are in, Negros and open sea are out', async () => {
  assert.equal(await inRegion(10.3303, 123.9067), true, 'Cebu IT Park'); assert.equal(await inRegion(9.5487, 123.7735), true, 'Alona Beach');
  assert.equal(await inRegion(9.3, 123.3), false, 'Dumaguete'); assert.equal(await inRegion(14.6, 121), false, 'Manila');
});
test('a point is named after its barangay, and the sea has no name', async () => {
  assert.match(await nameAt(10.3303, 123.9067), /, Cebu City$/); assert.equal(await nameAt(9.43, 124.3), '');
});
test('every barangay has a middle and a radius', async () => {
  const all = [...(await barangaySizes()).values()]; assert.ok(all.length > 2000);
  assert.ok(all.every(b => Number.isFinite(b.lat) && Number.isFinite(b.lng) && b.r >= .25));
});
