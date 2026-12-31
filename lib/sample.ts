// A marked example. Real places in Cebu and Bohol; times and prices are made up. Loads only on request.
import { addDays } from './dates';
import type { Category, Expense, OpenTrip, Stop } from './types';
export function sampleTrip(start: string): OpenTrip {
  const d = (n: number) => addDays(start, n), all = ['p1', 'p2', 'p3', 'p4'];
  const S = (id: string, day: number, start: string, end: string, title: string, cat: Category, place: string, lat: number, lng: number, cost: number, booked: boolean, notes = ''): Stop => ({ id, km: 0, date: d(day), start, end, title, cat, place, lat, lng, cost, booked, notes });
  const E = (id: string, title: string, cat: Category, amount: number, day: number, payer: string, stopId = '', partial = false): Expense => ({ id, title, cat, amount, date: d(day), payer, split: all, stopId, partial, transfer: false });
  return {
    trip: { name: 'Bohol weekend', start: d(0), end: d(2), budget: 24000, place: 'Panglao, Bohol', lat: 9.5781, lng: 123.7458, sample: true },
    people: ['Ana', 'Ben', 'Carlo', 'Dee'].map((name, i) => ({ id: `p${i + 1}`, name })),
    spots: [{ id: 'o1', name: "Carlo's family house", place: 'Near Baclayon Church', lat: 9.6262, lng: 123.9175, km: .8, url: '', notes: 'Made up, to show an estimated spot.' }],
    stops: [
      S('s1', 0, '08:00', '10:00', 'Ferry to Tagbilaran', 'travel', 'Pier 1, Cebu City', 10.2925, 123.9072, 3200, true, 'Be at the pier 45 minutes early.'),
      S('s2', 0, '10:30', '11:30', 'Pick up the van', 'travel', 'Tagbilaran City port', 9.6478, 123.8490, 4500, true),
      S('s3', 0, '12:00', '13:30', 'Lunch in town', 'food', 'Tagbilaran City', 9.6556, 123.8522, 1400, false),
      S('s5', 0, '16:30', '18:30', 'Sunset at Alona Beach', 'sight', 'Alona Beach, Panglao', 9.5487, 123.7735, 0, false),
      S('s6', 1, '08:00', '10:00', 'Chocolate Hills', 'sight', 'Carmen, Bohol', 9.7975, 124.1680, 400, false),
      S('s7', 1, '11:30', '13:00', 'Lunch by the Loboc River', 'food', 'Loboc, Bohol', 9.6383, 124.0348, 3400, false),
      S('s8', 1, '15:00', '16:00', 'Souvenirs', 'shop', 'Tagbilaran City', 9.6556, 123.8522, 1200, false),
      S('s9', 2, '', '', 'Beach morning', 'activity', 'Panglao, Bohol', 9.5487, 123.7735, 0, false),
      S('s10', 2, '15:00', '17:00', 'Ferry home', 'travel', 'Tagbilaran City port', 9.6478, 123.8490, 0, true, 'Round trip, already in the first fare.'),
    ],
    expenses: [E('e1', 'Ferry tickets', 'travel', 3200, 0, 'p1', 's1'), E('e2', 'Snacks and water', 'food', 800, 0, 'p2'), E('e3', 'Van down payment', 'travel', 1500, 0, 'p3', 's2', true)],
    // No place to sleep yet, on purpose: the Stays tab picks it up from here.
    stays: [{ id: 'b-oceancrest', ref: 'oceancrest', name: 'Royal Oceancrest Panglao 1', url: '', price: 0, place: 'Dauis, Panglao Island', lat: 9.59, lng: 123.8245, km: 0, kind: 'beach', votes: ['p1', 'p3'] }],
  };
}
