// Free time, overlaps and travel time, which the day plan and the activity form warn about.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { hours } from '@/lib/dates';
import { freeSlots, rushed } from '@/lib/plan';

const at = (start: string, end = '') => ({ start, end }), t = (h: number, m = 0) => h * 60 + m;
test('free time is what is left between 8 AM and 9 PM', () => {
  assert.deepEqual(freeSlots([]), [[t(8), t(21)]]);
  assert.deepEqual(freeSlots([at('11:30', '13:00'), at('08:00', '10:00'), at('')]), [[t(10), t(11, 30)], [t(13), t(21)]]);
  assert.deepEqual(freeSlots([at('05:00', '08:45'), at('09:00', '20:45')]), [], 'scraps under half an hour do not count');
  assert.deepEqual(freeSlots([at('09:00', '12:00'), at('10:00', '11:00'), at('22:00', '23:00')]), [[t(8), t(9)], [t(12), t(21)]], 'inside another, and after hours');
  assert.deepEqual(freeSlots([at('10:00')]), [[t(8), t(10)], [t(11), t(21)]], 'no end counts as an hour');
  assert.deepEqual(freeSlots([at('20:00', '02:00')]), [[t(8), t(20)]], 'past midnight');
});
test('a trip is rushed when the road takes longer than the time between', () => {
  assert.equal(rushed(23, 90), false); assert.equal(rushed(23, 30), true); assert.equal(rushed(.5, 0), false, 'a short walk never is');
});
test('a stretch of time says AM or PM once when it can', () => {
  assert.equal(hours('08:00', '10:00'), '8:00 to 10:00 AM'); assert.equal(hours('11:30', '13:00'), '11:30 AM to 1:00 PM'); assert.equal(hours('23:00', '00:30'), '11:00 PM to 12:30 AM');
});
