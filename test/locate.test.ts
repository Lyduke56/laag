import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { NamedPlace } from '@/lib/geo';
import { buildIndex, readClues } from '@/lib/locate';
import { dist, km } from '@/lib/places';
import { SPOTS } from '@/lib/region';
import { BUILDINGS } from '@/lib/stays-data';
import type { Point } from '@/lib/types';

const places: NamedPlace[] = JSON.parse(readFileSync('public/data/places.json', 'utf8'));
const index = buildIndex(places, SPOTS, BUILDINGS), read = (t: string, o?: Parameters<typeof readClues>[2]) => readClues(t, index, o);
const spot = (n: string): Point => { const s = SPOTS.find(x => x[0] === n)!; return { lat: s[2], lng: s[3] }; }, brgy = (n: string, m: string): Point => { const p = places.find(x => x[0] === n && x[1] === m)!; return { lat: p[2], lng: p[3] }; };
const near = (a: Point, b: Point, max: number, msg?: string) => assert.ok(km(a, b) <= max, `${msg || ''} ${km(a, b).toFixed(2)} km away`);

test('a landmark gives a tight circle, tighter still when it is next door', () => {
  const [a] = read('my cousin has a place near Alona Beach'), [b] = read('beside alona beach'); near(a, spot('Alona Beach'), .1); assert.ok(b.km < a.km && a.km < 1.2); assert.match(a.why, /^Near Alona Beach$/);
});
test('local words work too', () => {
  assert.ok(read('tapad sa Ayala')[0].km < .5); near(read('duol sa IT Park')[0], spot('Cebu IT Park'), .1); assert.ok(read('malapit sa Kawasan')[0].km < 1.2);
});
test('barangay with its town beats a town of the same name', () => {
  near(read('Danao, Panglao')[0], brgy('Danao', 'Panglao'), .01); near(read('brgy San Isidro, Tagbilaran')[0], brgy('San Isidro', 'Tagbilaran City'), .01);
});
test('a barangay in many towns needs a hint, or gives nothing', () => {
  assert.deepEqual(read('San Isidro na barangay').filter(x => /Tagbilaran/.test(x.why)), []); near(read('brgy San Isidro', { near: { lat: 9.65, lng: 123.86 } })[0], brgy('San Isidro', 'Tagbilaran City'), 12);
});
test('distance and direction move the point', () => {
  const m = { lat: 9.95, lng: 123.4 }, [a] = read('2 km north of Panagsama Beach'), p = spot('Panagsama Beach'); assert.ok(a.lat > p.lat); near(a, p, 2.1); assert.ok(km(a, p) > 1.9); assert.match(a.why, /about 2 km north of Panagsama/i); assert.ok(m);
  const [w] = read('10 min walk from Alona Beach'); assert.ok(w.km > .7 && w.km < 1.2, String(w.km)); assert.ok(read('10 minute drive from Alona Beach')[0].km > 3);
  assert.ok(Math.abs(read('Alona Beach, 5-10 min walk')[0].km - .75) < .15);
  assert.match(read('1.5km south of Moalboal')[0].why, /1\.5 km south of Moalboal/);
});
test('a distance plus a barangay gives a direction', () => {
  const [a] = read('15 min walk from Alona Beach, Danao, Panglao'), p = spot('Alona Beach'), d = brgy('Danao', 'Panglao'); assert.ok(km(a, d) < km(p, d)); assert.ok(km(a, p) > .8 && km(a, p) < 1.4);
});
test('between two places is halfway', () => { const [a] = read('house between Loboc and Bilar'), x = places.find(p => p[0] === 'Loboc')!, y = places.find(p => p[0] === 'Bilar')!; near(a, { lat: (x[2] + y[2]) / 2, lng: (x[3] + y[3]) / 2 }, .1); assert.match(a.why, /Between Loboc and Bilar/); });
test('spelling, short names and shared town names', () => {
  near(read('across Gaisano, Tabunok, Talisay')[0], brgy('Tabunoc', 'Talisay City'), .1); near(read('Baring, Carmen')[0], brgy('Baring', 'Carmen'), .1);
  near(read('Airbnb sa Lahug, 5 mins from IT Park')[0], spot('Cebu IT Park'), 1.4); assert.match(read('Airbnb sa Lahug, 5 mins from IT Park')[0].why, /Lahug/);
  assert.match(read('near the church in Loboc')[0].why, /^In Loboc$/); assert.deepEqual(read('bahay ni Lola'), []);
});
test('the word closest to the name decides', () => { assert.ok(read('behind the 7-Eleven near Alona Beach')[0].km > read('near the store beside Alona Beach')[0].km); });
test('province settles towns that share a name', () => {
  assert.ok(read('Carmen, Cebu')[0].lat > 10.4); assert.ok(read('Carmen, Bohol')[0].lat < 10); assert.ok(read('Pilar, Cebu')[0].lat > 10.4);
});
test('streets are not barangays, and unknown text gives nothing', () => { assert.deepEqual(read('Rizal Avenue'), []); assert.deepEqual(read("Tita Baby's house"), []); assert.deepEqual(read(''), []); });
test('a named town far from the landmark wins', () => { const [a] = read('near the basilica in Oslob'); near(a, brgy('Oslob', 'Cebu'), .1); });
test('every landmark, town and barangay can be found by its full name', () => {
  for (const [n, , lat, lng] of SPOTS) near(read(`near ${n}`)[0], { lat, lng }, .6, n);
  let miss = 0; for (const [n, m, lat, lng, r] of places) { const a = read(r === 1 ? `${n}, ${m}` : `barangay ${n}, ${m}`)[0]; if (!a || km(a, { lat, lng }) > 2) miss++; }
  assert.ok(miss < places.length * .02, `${miss} of ${places.length} missed`);
});

test('distances read well', () => assert.deepEqual([.02, .34, .97, .99, 2.04, 14.6].map(dist), ['50 m', '350 m', '950 m', '1 km', '2 km', '15 km']));
