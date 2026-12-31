import test from 'node:test';
import assert from 'node:assert/strict';
import * as X from '../js/logic.js';
import { sampleTrip } from '../js/sample.js';

const stop = (id, start, end, extra) => ({ id, title: id, date: '2027-02-05', start, end, cat: 'food', ...extra });

test('dates cross months and leap days locally', () => {
  assert.equal(X.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(X.tripDays({ start: '2026-12-30', end: '2027-01-02' }).length, 4);
  assert.equal(X.isDate('2027-02-30'), false);
});
test('clashes: overlaps count, back-to-back does not', () => {
  assert.deepEqual([...X.clashes([stop('a', '08:00', '10:00'), stop('b', '10:00', '11:00')])], []);
  assert.deepEqual([...X.clashes([stop('a', '08:00', '10:00'), stop('b', '09:30', '')])], ['a', 'b']);
  assert.equal(X.clashes([stop('a', '22:00', '02:00'), stop('b', '23:00', '23:30')]).size, 2);
});
test('split keeps every centavo and settles to zero', () => {
  const people = ['a', 'b', 'c'].map(id => ({ id })), bal = X.balances(people, [{ amount: 100, payer: 'a', split: ['a', 'b', 'c'] }, { amount: 45.5, payer: 'b', split: ['b', 'c'] }]);
  assert.equal(Object.values(bal).reduce((x, y) => x + y), 0);
  for (const p of X.settle(bal)) { bal[p.from] += Math.round(p.amount * 100); bal[p.to] -= Math.round(p.amount * 100); }
  assert.ok(Object.values(bal).every(v => v === 0));
});
test('budget does not count a paid stop twice', () => {
  const stops = [stop('a', '', '', { cost: 1000 }), stop('b', '', '', { cost: 500 })];
  const b = X.budget({ budget: 2000 }, stops, [{ stopId: 'a', amount: 900, cat: 'food' }, { stopId: 'b', amount: 200, cat: 'food', partial: true }]);
  assert.deepEqual([b.spent, b.upcoming, b.left], [1100, 300, 600]);
});
test('paying someone back settles up without counting as spending', () => {
  const people = [{ id: 'a' }, { id: 'b' }], e = [{ amount: 100, payer: 'a', split: ['a', 'b'], cat: 'food' }, { amount: 50, payer: 'b', split: ['a'], cat: 'other', transfer: true }];
  assert.deepEqual(X.settle(X.balances(people, e)), []);
  assert.equal(X.budget({ budget: 200 }, [], e).spent, 100);
});
test('votes from someone who left are not counted', () => {
  assert.deepEqual(X.likes({ votes: ['a', 'gone', 'b'] }, [{ id: 'a' }, { id: 'b' }]), ['a', 'b']);
});
test('type is guessed from the title', () => {
  assert.deepEqual(['Lunch at Loboc', 'Ferry home', 'Check in', 'Sunset at Alona Beach', 'Meet Ana'].map(X.guessCat), ['food', 'travel', 'stay', 'sight', '']);
});
test('headline numbers', () => assert.deepEqual([1, 30, 42, 120].map(X.words), ['One', 'Thirty', 'Forty-two', '120']));
test('locations from coordinates and map links', () => {
  assert.equal(X.parseLocation('9.65, 123.85').lng, 123.85);
  assert.deepEqual(X.parseLocation('https://www.google.com/maps/place/Alona+Beach/@9.5,123.7,15z/data=!3d9.5487!4d123.7735'), { lat: 9.5487, lng: 123.7735, name: 'Alona Beach' });
  assert.equal(X.parseLocation('https://maps.app.goo.gl/abc'), null);
  assert.equal(X.parseLocation('Panglao'), null);
});
test('pins outside the Philippines are dropped', () => {
  const s = stop('a', '', '', { lat: 35.68, lng: 139.69 });
  assert.equal(X.clean.stops(s).lat, null);
  assert.equal(X.clean.stops({ ...s, lat: 20.45, lng: 121.97 }).lat, 20.45);
});
test('calendar file escapes text and rolls overnight ends', () => {
  const ics = X.toICS({ name: 'T' }, [stop('a', '22:00', '05:00', { title: 'Bus, night' })]);
  assert.match(ics, /DTEND:20270206T050000/); assert.match(ics, /SUMMARY:Bus\\, night/);
});
test('sample trip survives cleaning', () => {
  const t = sampleTrip('2027-01-29');
  assert.ok(t.stops.every(s => X.clean.stops(s).title === s.title));
  assert.equal(X.budget(t.trip, t.stops, t.expenses).left, 9100);
});
