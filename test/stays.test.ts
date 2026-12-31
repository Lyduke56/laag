import { test } from 'vitest';
import assert from 'node:assert/strict';
import { REGION, SPOTS } from '@/lib/region';
import * as Y from '@/lib/stays';
import { BUILDINGS, SOURCES } from '@/lib/stays-data';
import type { Point } from '@/lib/types';

const at = (n: string): Point => { const s = SPOTS.find(x => x[0] === n)!; return { lat: s[2], lng: s[3] }; };

test('IT Park finds condos nearby, nearest first', () => {
  const { list } = Y.near(at('Cebu IT Park'), 0, 3);
  assert.ok(list.length >= 6); assert.match(list[0].name, /Avida/);
  assert.deepEqual(list.map(b => b.away), list.map(b => b.away).sort((a, b) => a - b));
});
test('every place falls back to an estimate', () => {
  for (const s of SPOTS) for (const size of [0, 1, 2, 3]) { const r = Y.areaRate({ lat: s[2], lng: s[3] }, size); assert.ok(r.lo >= 1000 && r.lo < r.mid && r.mid < r.hi, `${s[0]} ${JSON.stringify(r)}`); }
  assert.equal(Y.areaAt(at('Alona Beach')).name, 'Panglao'); assert.equal(Y.areaAt(at('Cebu IT Park')).name, 'Lahug and IT Park');
  assert.equal(Y.areaAt(at('Chocolate Hills')).name, 'Bohol'); assert.equal(Y.areaAt(at('Osmeña Peak')).name, 'Cebu province'); assert.equal(Y.areaAt(at('Kota Beach')).name, 'Bantayan Island');
});
test('bigger units cost more, in every building', () => { for (const b of BUILDINGS) { const r = [0, 1, 2, 3].map(s => Y.rate(b, s)); assert.ok(r.every((x, i) => x.lo < x.hi && (!i || x.lo > r[i - 1].lo)), b.id); assert.ok(b.src.every(k => SOURCES[k]?.[1].startsWith('https://')), b.id); } });
test('a price someone typed in is kept to the peso', () => { for (const price of [20, 1234, 1999.5]) assert.equal(Y.middle(Y.rate({ price }, 1)), price); });
test('group size picks a unit size', () => assert.deepEqual([1, 2, 4, 5, 9, 14].map(Y.sizeFor), [0, 0, 1, 2, 3, 3]));
test('Sinulog weekend is flagged', () => {
  assert.equal(Y.sinulog('2027-01-15', 2), true); assert.equal(Y.sinulog('2027-01-17', 1), true);
  assert.equal(Y.sinulog('2027-01-19', 2), false); assert.equal(Y.sinulog('2027-02-15', 2), false);
});
test('live links carry place, dates and guests', () => {
  const l = Y.links('Moalboal, Cebu', '2027-01-29', '2027-01-31', 4);
  assert.equal(l.airbnb, 'https://www.airbnb.com/s/Moalboal--Cebu--Philippines/homes?checkin=2027-01-29&checkout=2027-01-31&adults=4'); assert.match(l.booking, /group_adults=4/);
});
test('all places sit inside the region box', () => { for (const [n, , a, o] of [...SPOTS, ...BUILDINGS.map(b => [b.name, '', b.lat, b.lng] as const)]) assert.ok(a > REGION.south && a < REGION.north && o > REGION.west && o < REGION.east, n); });
