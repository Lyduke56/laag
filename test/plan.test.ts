import { test } from 'vitest';
import assert from 'node:assert/strict';
import { clean } from '@/lib/clean';
import { addDays, isDate, tripDays } from '@/lib/dates';
import { toICS } from '@/lib/ics';
import { balances, budget, likes, settle } from '@/lib/money';
import { parseLocation } from '@/lib/places';
import { clashes, guessCat } from '@/lib/plan';
import { sampleTrip } from '@/lib/sample';
import { words } from '@/lib/text';
import type { Stop } from '@/lib/types';

const stop = (id: string, start: string, end: string, extra: Partial<Stop> = {}): Stop => ({ id, title: id, date: '2027-02-05', start, end, cat: 'food', place: '', lat: null, lng: null, km: 0, cost: 0, booked: false, notes: '', ...extra });
const paid = (e: { amount: number; stopId?: string; partial?: boolean; transfer?: boolean; payer?: string; split?: string[] }) => ({ stopId: '', partial: false, transfer: false, cat: 'food' as const, payer: '', split: [], ...e });

test('dates cross months and leap days locally', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(tripDays({ start: '2026-12-30', end: '2027-01-02' }).length, 4);
  assert.equal(isDate('2027-02-30'), false);
});
test('clashes: overlaps count, back-to-back does not', () => {
  assert.deepEqual([...clashes([stop('a', '08:00', '10:00'), stop('b', '10:00', '11:00')])], []);
  assert.deepEqual([...clashes([stop('a', '08:00', '10:00'), stop('b', '09:30', '')])], ['a', 'b']);
  assert.equal(clashes([stop('a', '22:00', '02:00'), stop('b', '23:00', '23:30')]).size, 2);
});
test('split keeps every centavo and settles to zero', () => {
  const people = ['a', 'b', 'c'].map(id => ({ id })), bal = balances(people, [{ amount: 100, payer: 'a', split: ['a', 'b', 'c'] }, { amount: 45.5, payer: 'b', split: ['b', 'c'] }]);
  assert.equal(Object.values(bal).reduce((x, y) => x + y), 0);
  for (const p of settle(bal)) { bal[p.from] += Math.round(p.amount * 100); bal[p.to] -= Math.round(p.amount * 100); }
  assert.ok(Object.values(bal).every(v => v === 0));
});
test('budget does not count a paid stop twice', () => {
  const stops = [stop('a', '', '', { cost: 1000 }), stop('b', '', '', { cost: 500 })];
  const b = budget({ budget: 2000 }, stops, [paid({ stopId: 'a', amount: 900 }), paid({ stopId: 'b', amount: 200, partial: true })]);
  assert.deepEqual([b.spent, b.upcoming, b.left], [1100, 300, 600]);
});
test('paying someone back settles up without counting as spending', () => {
  const people = [{ id: 'a' }, { id: 'b' }], e = [paid({ amount: 100, payer: 'a', split: ['a', 'b'] }), paid({ amount: 50, payer: 'b', split: ['a'], transfer: true })];
  assert.deepEqual(settle(balances(people, e)), []);
  assert.equal(budget({ budget: 200 }, [], e).spent, 100);
});
test('votes from someone who left are not counted', () => {
  assert.deepEqual(likes({ votes: ['a', 'gone', 'b'] }, [{ id: 'a' }, { id: 'b' }]), ['a', 'b']);
});
test('type is guessed from the title', () => {
  assert.deepEqual(['Lunch at Loboc', 'Ferry home', 'Check in', 'Sunset at Alona Beach', 'Meet Ana'].map(guessCat), ['food', 'travel', 'stay', 'sight', '']);
});
test('headline numbers', () => assert.deepEqual([1, 30, 42, 120].map(words), ['One', 'Thirty', 'Forty-two', '120']));
test('locations from coordinates and map links', () => {
  assert.equal(parseLocation('9.65, 123.85')?.lng, 123.85);
  assert.deepEqual(parseLocation('https://www.google.com/maps/place/Alona+Beach/@9.5,123.7,15z/data=!3d9.5487!4d123.7735'), { lat: 9.5487, lng: 123.7735, name: 'Alona Beach' });
  assert.equal(parseLocation('https://maps.app.goo.gl/abc'), null);
  assert.equal(parseLocation('Panglao'), null);
});
test('pins outside the Philippines are dropped', () => {
  const s = stop('a', '', '', { lat: 35.68, lng: 139.69 });
  assert.equal(clean.stops(s)?.lat, null);
  assert.equal(clean.stops({ ...s, lat: 20.45, lng: 121.97 })?.lat, 20.45);
});
test('calendar file escapes text and rolls overnight ends', () => {
  const ics = toICS({ name: 'T' }, [stop('a', '22:00', '05:00', { title: 'Bus, night' })]);
  assert.match(ics, /DTEND:20270206T050000/); assert.match(ics, /SUMMARY:Bus\\, night/);
});
test('sample trip survives cleaning', () => {
  const t = sampleTrip('2027-01-29');
  assert.ok(t.stops.every(s => clean.stops(s)?.title === s.title));
  assert.equal(budget(t.trip, t.stops, t.expenses).left, 9100);
});
