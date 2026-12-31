// Finds condos and apartments near a point and estimates the nightly price. Pure: covered by test/stays.test.js.
// Nothing here is live. Every number was read from a public page in December 2026; `src` says which.
import { km } from './logic.js';

export const CHECKED = 'December 2026';
const USD = 61.3; // pesos per US dollar, the rate AirROI uses for the same period
const SRC = {
  rentpad: ['Rentpad', 'https://rentpad.com.ph/short-term-rentals/cebu/apartment'], ch24: ['Cebu Hotels 24', 'https://cebuhotels24.com/cebu-condos/'],
  cozy: ['cozycozy', 'https://www.cozycozy.com/au/cebu-short-term-rentals'], cozym: ['cozycozy', 'https://www.cozycozy.com/us/moalboal-vacation-rentals'],
  rbo: ['Rent By Owner', 'https://www.rentbyowner.com/all/philippines/central-visayas/lapu-lapu/mactan-newtown-complex'], hotels: ['Hotels.com', 'https://www.hotels.com/ho3986678400/'],
  bk: ['Booking.com', 'https://www.booking.com/condos/city/ph/mactan.html'], abmid: ['Airbnb', 'https://www.airbnb.com/rooms/1133342720113380142'], exp: ['Expedia', 'https://www.expedia.com/Destinations-In-Bohol.d6138623.Vacation-Rental-Destinations'],
  poh: ['Planet of Hotels', 'https://en.planetofhotels.com/philippines/moalboal/apartments'], bkm: ['Booking.com', 'https://www.booking.com/apartments/city/ph/moalboal.html'],
  pohA: ['Planet of Hotels', 'https://en.planetofhotels.com/philippines/panglao/affordable-rooms-alona'], bkr: ['Booking.com', 'https://www.booking.com/apartments/region/ph/panglao.html'], bkp: ['Booking.com', 'https://www.booking.com/apartments/city/ph/panglao.html'],
  roi: ['AirROI', 'https://www.airroi.com/airbnb-data/philippines/central-visayas'], roiC: ['AirROI', 'https://www.airroi.com/airbnb-data/philippines/central-visayas/cebu-city'], roiL: ['AirROI', 'https://www.airroi.com/airbnb-data/philippines/central-visayas/lapu-lapu'],
  roiM: ['AirROI', 'https://www.airroi.com/airbnb-data/philippines/cebu/moalboal'], roiP: ['AirROI', 'https://www.airroi.com/airbnb-data/philippines/bohol/panglao'], roiS: ['AirROI', 'https://www.airroi.com/airbnb-data/philippines/cebu/santa-fe'], roiX: ['AirROI', 'https://www.airroi.com/airbnb-data/philippines/cebu'],
  tics: ['Airbtics', 'https://airbtics.com/annual-airbnb-revenue-in-cebu-city-philippines'],
};
export const source = k => SRC[k];

// Bedroom steps: AirROI's average nightly rates for Cebu City (studio 1,875; 1 bed 2,427; 2 beds 3,945; 3 beds 7,383), as multiples of a studio.
export const SIZES = [['Studio', 1, 2], ['1 bedroom', 1.29, 4], ['2 bedrooms', 2.1, 6], ['3 bedrooms', 3.94, 9]];
export const sizeFor = guests => { const i = SIZES.findIndex(s => guests <= s[2]); return i < 0 ? 3 : i; };

const usd = (a, b = a) => [a * USD, b * USD];
// [id, name, area, lat, lng, kind, prices seen, size they were for, sources, perks]
// Pins mark the street or barangay, not the front door.
const B = (id, name, area, lat, lng, kind, seen, size, src, perks = '') => ({ id, name, area, lat, lng, kind, seen, size, src, perks });
export const BUILDINGS = [
  B('avida-riala', 'Avida Towers Riala', 'IT Park, Cebu City', 10.3288, 123.9075, 'tower', [1255, 1420], 0, ['cozy']),
  B('avida-cebu', 'Avida Towers Cebu', 'IT Park, Cebu City', 10.3299, 123.9048, 'tower', usd(42), 0, ['ch24']),
  B('horizons', 'Horizons 101', 'General Maxilom Avenue, Cebu City', 10.3112, 123.8938, 'tower', [1300, 47 * USD], 0, ['rentpad', 'ch24'], 'Pool and gym'),
  B('mabolo-garden', 'Mabolo Garden Flats', 'Mabolo, Cebu City', 10.3140, 123.9165, 'tower', [1500, 29 * USD], 0, ['rentpad', 'ch24']),
  B('persimmon', 'The Persimmon', 'Mabolo, Cebu City', 10.3178, 123.9160, 'tower', [1300, 1300], 0, ['cozy']),
  B('ramos', 'City Suites Ramos Tower', 'F. Ramos Street, Cebu City', 10.3068, 123.8960, 'tower', usd(43), 0, ['ch24']),
  B('winland', 'Winland Tower', 'Juana Osmeña Extension, Cebu City', 10.3135, 123.8965, 'tower', usd(24), 0, ['ch24']),
  B('citadines', 'Citadines Cebu City', 'Baseline Center, Cebu City', 10.3108, 123.8962, 'tower', usd(62), 0, ['ch24'], 'Serviced apartments'),
  B('avalon', 'Avalon Condominium', 'Cebu Business Park', 10.3172, 123.9078, 'tower', usd(58), 0, ['ch24']),
  B('cenia', 'Quest Serviced Residences', 'Grand Cenia, Archbishop Reyes Avenue, Cebu City', 10.3185, 123.9040, 'tower', usd(80), 0, ['ch24'], 'Serviced apartments'),
  B('padgett', 'The Padgett Place', 'Molave Street, Lahug, Cebu City', 10.3225, 123.8995, 'tower', usd(104), 1, ['ch24']),
  B('laguardia', 'La Guardia Flats 2', 'Lahug, Cebu City', 10.3320, 123.8990, 'house', usd(19), 0, ['ch24']),
  B('casamira', 'Casa Mira Towers Guadalupe', 'V. Rama Avenue, Cebu City', 10.3130, 123.8850, 'tower', [1800, 1800], 0, ['rentpad']),
  B('amalfi', 'Amalfi Oasis', 'City di Mare, South Road Properties, Cebu City', 10.2705, 123.8730, 'beach', usd(56, 77), 1, ['ch24']),
  B('midpoint', 'The Midpoint Residences', 'A.S. Fortuna Street, Mandaue City', 10.3425, 123.9190, 'tower', usd(23, 31), 0, ['abmid'], 'Pool and gym'),
  B('arsenia', 'Arsenia Suites', 'Basak, Mandaue City', 10.3583, 123.9530, 'house', [2100, 2100], 2, ['rentpad']),
  B('newtown', 'The Mactan Newtown', 'Mactan, Lapu-Lapu City', 10.3090, 124.0110, 'beach', [2500, 89 * USD], 0, ['hotels', 'rbo'], 'Pools, walk to the beach'),
  B('tambuli', 'Tambuli Seaside Living', 'Buyong, Maribago, Lapu-Lapu City', 10.2935, 124.0010, 'beach', usd(112), 1, ['rbo'], 'Seafront resort grounds'),
  B('amisa', 'Amisa Private Residences', 'Punta Engaño, Lapu-Lapu City', 10.3170, 124.0300, 'beach', usd(66), 0, ['rbo'], 'Waterfront'),
  B('mirada', 'La Mirada Residences', 'Maribago, Lapu-Lapu City', 10.2870, 123.9985, 'beach', usd(106, 109), 1, ['bk', 'rbo'], 'Ocean views, 3 pools'),
  B('saekyung', 'Saekyung Village 1', 'Marigondon, Lapu-Lapu City', 10.2721, 123.9784, 'tower', usd(18), 0, ['rbo']),
  B('kiener', 'Kiener Hills', 'Pusok, Lapu-Lapu City', 10.3190, 123.9720, 'house', [1800, 1800], 1, ['rentpad']),
  B('primeworld', 'Primeworld District', 'Agus, Lapu-Lapu City', 10.2900, 123.9830, 'tower', [1650, 1650], 0, ['rentpad']),
  B('oceancrest', 'Royal Oceancrest Panglao 1', 'Dauis, Panglao Island', 9.5900, 123.8245, 'beach', usd(32, 38), 1, ['exp'], 'Pool and gym, sea views'),
  B('affordable', 'Affordable Rooms in Alona', 'Circumferential Road, Tawala, Panglao', 9.5562, 123.7708, 'house', usd(28), 0, ['pohA']),
  B('malipaj', 'Malipaj Apartments', 'Panglao, near Alona Beach', 9.5538, 123.7768, 'house', usd(26.31), 0, ['bkr']),
  B('moravian', 'Panglao Moravian Apartments', 'Panglao, near Alona Beach', 9.5588, 123.7672, 'house', usd(29.13), 0, ['bkp']),
  B('lg', 'LG Apartments', 'Hontanosas Road, Danao, Panglao', 9.5605, 123.7590, 'house', usd(23.48), 0, ['bkp']),
  B('puntakana', 'Puntakana Apartelle', 'Daorong, Danao, Panglao', 9.5650, 123.7560, 'house', usd(55.77, 59), 1, ['bkp']),
  B('kassffer', 'Kassffer Apartment', 'Danao, Panglao', 9.5625, 123.7640, 'house', usd(82.82), 1, ['bkp']),
  B('althea', 'Althea Apartelle', 'Panagsama Road, Moalboal', 9.9470, 123.3740, 'house', usd(19.6), 0, ['bkm']),
  B('mangoes', 'Mangoes Place', 'Near Panagsama Beach, Moalboal', 9.9500, 123.3712, 'house', usd(32, 40), 1, ['poh']),
  B('michaels', "Michael's Apartment", 'Moalboal', 9.9440, 123.3725, 'house', usd(39), 1, ['poh']),
  B('alemanya', 'La Casa Alemanya', 'Moalboal', 9.9415, 123.3790, 'house', usd(33), 1, ['poh']),
  B('kendra', 'Villa Kendra', 'Tongo Point Road, Moalboal', 9.9425, 123.3722, 'house', usd(25, 41), 1, ['poh']),
  B('ciris', "Ciri's Apartelle", 'Tongo Point Road, Moalboal', 9.9390, 123.3752, 'house', usd(34), 1, ['poh']),
  B('lovi', 'Villa Lovi Panagsama Beach', 'Panagsama, Moalboal', 9.9488, 123.3692, 'beach', usd(18, 22), 0, ['cozym']),
  B('posada', 'La Posada Del Mar apartments', 'Moalboal', 9.9545, 123.3780, 'house', usd(23, 31), 0, ['cozym']),
  B('mapts', 'Moalboal Apartments', 'Moalboal', 9.9450, 123.3800, 'house', usd(19, 27), 0, ['cozym']),
];

// What people usually pay in an area: [low, middle, high] for a night. Where a page gives only an average, the
// spread around it follows Cebu City's (AirROI: average 2,631, middle 1,950, quarters 1,595 and 2,645).
const avg = n => [n * .606, n * .741, n * 1.005], mid = n => [n * .818, n, n * 1.356];
const A = (name, lat, lng, r, rate, src) => ({ name, lat, lng, r, rate, src });
export const AREAS = [
  A('Lahug and IT Park', 10.3310, 123.9010, 1.7, mid(2036), 'tics'), A('Mabolo', 10.3160, 123.9170, 1.1, mid(1845), 'tics'), A('Capitol and Fuente', 10.3110, 123.8930, 1, mid(1908), 'tics'),
  A('Guadalupe', 10.3190, 123.8800, 1.4, mid(1781), 'tics'), A('Banilad', 10.3430, 123.9130, 1.4, mid(1718), 'tics'), A('Cebu City', 10.3100, 123.8900, 9, [1595, 1950, 2645], 'roiC'),
  A('Mandaue City', 10.3400, 123.9400, 4.5, [1415, 1815, 2770], 'roiL'), A('Lapu-Lapu City', 10.2950, 123.9900, 9, avg(3207), 'roiL'), A('Talisay City', 10.2450, 123.8450, 5, mid(1845), 'tics'),
  A('Liloan', 10.4000, 123.9950, 5, mid(2163), 'tics'), A('Consolacion', 10.3770, 123.9570, 3, mid(1654), 'tics'), A('Minglanilla', 10.2450, 123.7950, 4, mid(1718), 'tics'),
  A('Moalboal', 9.9500, 123.3850, 9, [1680, 38 * USD, 55 * USD], 'roiM'), A('Oslob', 9.4900, 123.3900, 12, avg(4301), 'roi'), A('Bantayan Island', 11.1800, 123.7700, 17, avg(2433), 'roiS'),
  A('Camotes Islands', 10.6500, 124.3700, 16, avg(3116), 'roi'), A('Panglao', 9.5750, 123.7650, 8, [27 * USD, 42 * USD, 68 * USD], 'roiP'), A('Dauis', 9.6050, 123.8300, 5, avg(3989), 'roi'),
  A('Tagbilaran City', 9.6550, 123.8600, 5, avg(2846), 'roi'), A('Anda and Guindulman', 9.7500, 124.5300, 14, avg(4727), 'roi'), A('Carcar', 10.1070, 123.6400, 7, avg(3602), 'roi'), A('Dumanjug', 10.0550, 123.4350, 8, avg(3791), 'roi'),
];
const WIDE = { Cebu: A('Cebu province', 0, 0, 0, avg(3610), 'roiX'), Bohol: A('Bohol', 0, 0, 0, avg(3605), 'roiX') };
export const isBohol = p => p.lat < 10.25 && p.lng > 123.68 && !(p.lat > 9.93 && p.lng < 123.72);

/** The tightest known area around a point, or the province when none covers it. */
export function areaAt(p) {
  const hit = AREAS.filter(a => km(a, p) <= a.r).sort((a, b) => a.r - b.r)[0];
  return hit || WIDE[isBohol(p) ? 'Bohol' : 'Cebu'];
}
const round = n => Math.round(n / 50) * 50;
const range = ([lo, hi], from, to) => { const m = SIZES[to][1] / SIZES[from][1]; return [round(lo * m), round(hi * m)]; };
export function areaRate(p, size) { const a = areaAt(p), m = SIZES[size][1]; return { ...a, lo: round(a.rate[0] * m), mid: round(a.rate[1] * m), hi: round(a.rate[2] * m) }; }
/** Nightly range for a building. One price seen becomes a range of about 10% under to 30% over. */
export function rate(b, size, at = b) {
  if (b.price) return { lo: b.price, hi: b.price };
  if (!b.seen) { const a = areaRate(at, size); return { lo: a.lo, hi: a.hi }; } // added by the group with no price
  const [lo, hi] = b.seen, [l, h] = range(hi / lo < 1.15 ? [lo * .9, hi * 1.3] : [lo, hi], b.size, size);
  return { lo: l, hi: h };
}
/** One figure for a range. A price someone typed in is exact, so it is never rounded. */
export const middle = r => r.lo === r.hi ? r.lo : round((r.lo + r.hi) / 2);

/** Buildings near a point, nearest first. Widens the circle once if nothing is inside it. */
export function near(p, size, radius, extra = []) {
  const all = [...extra, ...BUILDINGS].filter(b => b.lat != null).map(b => ({ ...b, ...rate(b, size), km: km(p, b) })).sort((a, b) => a.km - b.km);
  return { list: all.filter(b => b.km <= radius), next: all.find(b => b.km > radius) };
}
const AIRPORTS = [{ lat: 10.3133, lng: 123.9827 }, { lat: 9.5710, lng: 123.7710 }];
export const KINDS = [['all', 'All'], ['tower', 'City condos'], ['beach', 'By the sea'], ['house', 'Small apartments'], ['cheap', 'Low cost'], ['air', 'Near the airport'], ['saved', 'Saved']];
export const fits = (b, k, saved) => k === 'all' || k === b.kind || k === 'saved' && saved.has(b.id) || k === 'cheap' && b.lo <= 1700 || k === 'air' && AIRPORTS.some(a => km(a, b) < 7);

/** Sinulog, Cebu City's biggest festival, peaks on the third Sunday of January. */
export function sinulog(date, nights) {
  const [y, m, d] = date.split('-').map(Number); if (m !== 1) return false;
  const first = new Date(y, 0, 1).getDay(), sun = 15 + (7 - first) % 7;
  return d <= sun && d + nights > sun - 3;
}
/** Search links with the dates and group size filled in. Both sites show live prices and availability. */
export function links(place, checkin, checkout, guests) {
  const slug = `${place}, Philippines`.replace(/[^\p{L}\p{N},\- ]/gu, '').split(/,\s*/).map(s => s.trim().replace(/\s+/g, '-')).join('--');
  return {
    airbnb: `https://www.airbnb.com/s/${encodeURIComponent(slug)}/homes?checkin=${checkin}&checkout=${checkout}&adults=${guests}`,
    booking: `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(`${place}, Philippines`)}&checkin=${checkin}&checkout=${checkout}&group_adults=${guests}&no_rooms=1&nflt=ht_id%3D201`,
  };
}
