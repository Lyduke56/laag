// Pure functions only: no DOM, no storage. Covered by test/logic.test.js.
export const CATS = {
  travel: 'Transport', stay: 'Place to stay', food: 'Food', sight: 'Sightseeing',
  activity: 'Activity', shop: 'Shopping', other: 'Other',
};
/** Lower case with accents removed, so "Osmena" finds "Osmeña". */
export const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// Dates are local "YYYY-MM-DD" strings; never go through UTC.
const p2 = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
export const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && iso(toDate(s)) === s;
export const isTime = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');
export function tripDays(trip) {
  if (!trip?.start || !trip?.end || trip.end < trip.start) return [];
  return Array.from({ length: Math.min(daysBetween(trip.start, trip.end) + 1, 90) }, (_, i) => addDays(trip.start, i));
}

export const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
/** Start and end in minutes. An end at or before the start runs past midnight. */
export function span(s) {
  const a = mins(s.start);
  if (!s.end) return [a, a];
  const b = mins(s.end);
  return [a, b <= a ? b + 1440 : b];
}
export const byTime = (a, b) => a.date.localeCompare(b.date) || (a.start || '99').localeCompare(b.start || '99') || a.title.localeCompare(b.title);
export const dayStops = (stops, date) => stops.filter(s => s.date === date).sort(byTime);

/** Ids of timed stops on one day that overlap another. */
export function clashes(stops) {
  const out = new Set(), t = stops.filter(s => s.start);
  t.forEach((a, i) => t.slice(i + 1).forEach(b => {
    const [a1, a2] = span(a), [b1, b2] = span(b);
    if (a1 < b2 && b1 < a2 || a1 === b1) { out.add(a.id); out.add(b.id); }
  }));
  return out;
}

/** "1 h 30 min" */
export const length = m => [m >= 60 && `${Math.floor(m / 60)} h`, m % 60 && `${m % 60} min`].filter(Boolean).join(' ');
export const toClock = m => { const n = ((m % 1440) + 1440) % 1440; return `${p2(Math.floor(n / 60))}:${p2(n % 60)}`; };
/** Whole numbers in words, for headlines: 30 is "Thirty". Figures from 100 up. */
export function words(n) {
  const one = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'], ten = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  return n > 99 ? String(n) : n < 20 ? one[n] : ten[Math.floor(n / 10)] + (n % 10 ? `-${one[n % 10].toLowerCase()}` : '');
}
export const initials = n => n.trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();

/** Suggests a type from the words in a title; '' when nothing fits. */
export function guessCat(title) {
  const t = title.toLowerCase();
  for (const [cat, re] of [
    ['food', /\b(breakfast|lunch|dinner|brunch|merienda|snacks?|eat|food|restaurant|caf[eé]|coffee|lechon|bbq|ihaw|drinks|kaon|kain)\b/],
    ['stay', /\b(check.?in|check.?out|hotel|hostel|airbnb|resort|homestay|overnight|room|villa)\b/],
    ['travel', /\b(ferry|flight|fly|bus|van|jeep(ney)?|taxi|grab|drive|airport|port|pier|boat transfer|depart|arrive|arrival|departure|pick.?up|drop.?off|ride|motor|habal)\b/],
    ['shop', /\b(shop(ping)?|souvenirs?|pasalubong|market|mall|groceries|grocery)\b/],
    ['activity', /\b(swim(ming)?|snorkel(ing|ling)?|div(e|ing)|surf(ing)?|hik(e|ing)|trek(king)?|canyoneering|kayak(ing)?|island hopping|zipline|karaoke|videoke|games?|party)\b/],
    ['sight', /\b(beach|falls|hills?|church|museum|view(point)?|sunset|sunrise|tour|park|temple|shrine|cave|lake|volcano|visit|sanctuary|terraces)\b/],
  ]) if (re.test(t)) return cat;
  return '';
}

// The country's extent, Kalayaan and Batanes included.
export const PH = { south: 4.3, west: 114, north: 21.4, east: 127 };
export const inPH = (lat, lng) => lat >= PH.south && lat <= PH.north && lng >= PH.west && lng <= PH.east;
export const hasPin = s => Number.isFinite(s?.lat) && Number.isFinite(s?.lng);
export function km(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2), y = Math.sin((b.lng - a.lng) * r / 2);
  return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a.lat * r) * Math.cos(b.lat * r) * y * y));
}
/** Reads "9.65, 123.85" or a full Google Maps link. Null when neither. */
export function parseLocation(text) {
  const t = String(text).trim();
  const N = '(-?\\d{1,3}(?:\\.\\d+)?)';
  const m = t.match(new RegExp(`^${N}\\s*,\\s*${N}$`))
    || /^https?:/.test(t) && (t.match(new RegExp(`!3d${N}!4d${N}`)) || t.match(new RegExp(`[?&](?:q|query|ll|destination)=${N}(?:,|%2C)${N}`)) || t.match(new RegExp(`@${N},${N}`)));
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  if (Math.abs(lat) > 85 || Math.abs(lng) > 180) return null;
  let name = '';
  try { name = decodeURIComponent((t.match(/\/place\/([^/@]+)/)?.[1] || '').replace(/\+/g, ' ')); } catch { /* malformed escape */ }
  return { lat, lng, name };
}
export function directionsUrl(stops) {
  const p = stops.filter(hasPin).map(s => `${s.lat},${s.lng}`);
  if (!p.length) return '';
  if (p.length === 1) return `https://www.google.com/maps/search/?api=1&query=${p[0]}`;
  const mid = p.slice(1, -1).slice(0, 9).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${p[0]}&destination=${p.at(-1)}` + (mid ? `&waypoints=${encodeURIComponent(mid)}` : '');
}

/** 0.34 -> "350 m", 2.04 -> "2 km". */
export const dist = k => k < .975 ? `${Math.max(50, Math.round(k * 20) * 50)} m` : `${k < 10 ? k.toFixed(1).replace('.0', '') : Math.round(k)} km`;
export const money = n => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
const cents = n => Math.round((+n || 0) * 100);

/** Planned cost still to pay: nothing once a full expense is logged, the remainder after part payments. */
export function toPay(stop, expenses) {
  const mine = expenses.filter(e => e.stopId === stop.id);
  if (mine.some(e => !e.partial)) return 0;
  return Math.max(0, cents(stop.cost) - mine.reduce((n, e) => n + cents(e.amount), 0)) / 100;
}
/** Spent = logged expenses. Upcoming = what the planned stops still need. */
export function budget(trip, stops, expenses) {
  const cats = {};
  const at = k => cats[k in CATS ? k : 'other'] ||= { spent: 0, upcoming: 0 };
  expenses.filter(e => !e.transfer).forEach(e => { at(e.cat).spent += cents(e.amount); });
  stops.forEach(s => { const due = cents(toPay(s, expenses)); if (due) at(s.cat).upcoming += due; });
  let spent = 0, upcoming = 0;
  for (const c of Object.values(cats)) { spent += c.spent; upcoming += c.upcoming; c.spent /= 100; c.upcoming /= 100; }
  return { total: +trip?.budget || 0, spent: spent / 100, upcoming: upcoming / 100, left: (cents(trip?.budget) - spent - upcoming) / 100, cats };
}

/** Votes on a place from people still in the group. Removing someone leaves their id behind in `votes`. */
export const likes = (stay, people) => stay.votes.filter(id => people.some(p => p.id === id));

/** Balance per person in centavos: positive is owed money. Leftover centavos go to the first people in the split. */
export function balances(people, expenses) {
  const bal = Object.fromEntries(people.map(p => [p.id, 0]));
  for (const e of expenses) {
    const split = (e.split || []).filter(id => id in bal);
    if (!(e.payer in bal) || !split.length) continue;
    const c = cents(e.amount), each = Math.floor(c / split.length), rest = c - each * split.length;
    bal[e.payer] += c;
    split.forEach((id, i) => { bal[id] -= each + (i < rest ? 1 : 0); });
  }
  return bal;
}
/** Greedy settle-up: at most people − 1 payments. */
export function settle(bal) {
  const owe = [], due = [], out = [];
  for (const [id, v] of Object.entries(bal)) if (v) (v < 0 ? owe : due).push({ id, v: Math.abs(v) });
  owe.sort((a, b) => b.v - a.v); due.sort((a, b) => b.v - a.v);
  for (let i = 0, j = 0; i < owe.length && j < due.length;) {
    const v = Math.min(owe[i].v, due[j].v);
    out.push({ from: owe[i].id, to: due[j].id, amount: v / 100 });
    if (!(owe[i].v -= v)) i++;
    if (!(due[j].v -= v)) j++;
  }
  return out;
}

/** Side-by-side lanes for overlapping blocks. `min` is the shortest height in minutes. */
export function lanes(stops, min = 40) {
  const items = stops.filter(s => s.start).sort(byTime).map(s => { const [a, b] = span(s); return { s, a, b: Math.max(b, a + min) }; });
  let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map(g => g.lane + 1)); group.forEach(g => { g.of = n; }); group = []; };
  for (const it of items) {
    if (it.a >= end) close();
    let l = 0; while (group.some(g => g.lane === l && g.b > it.a)) l++;
    it.lane = l; group.push(it); end = Math.max(end, it.b);
  }
  close();
  return items;
}

export function toICS(trip, stops) {
  const t = v => String(v || '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const at = (d, h) => d.replace(/-/g, '') + 'T' + h.replace(':', '') + '00';
  const enc = new TextEncoder();
  const fold = l => { let out = '', n = 0; for (const ch of l) { const w = enc.encode(ch).length; if (n + w > 73) { out += '\r\n '; n = 1; } out += ch; n += w; } return out; };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Group trip planner//EN', `X-WR-CALNAME:${t(trip.name)}`];
  for (const s of [...stops].sort(byTime)) {
    L.push('BEGIN:VEVENT', `UID:${s.id}@group-trip-planner`, `DTSTAMP:${stamp}`);
    if (s.start) {
      L.push(`DTSTART:${at(s.date, s.start)}`);
      if (s.end) L.push(`DTEND:${at(s.end <= s.start ? addDays(s.date, 1) : s.date, s.end)}`);
    } else L.push(`DTSTART;VALUE=DATE:${s.date.replace(/-/g, '')}`);
    L.push(`SUMMARY:${t(s.title)}`);
    if (s.place) L.push(`LOCATION:${t(s.place)}`);
    if (hasPin(s)) L.push(`GEO:${s.lat};${s.lng}`);
    if (s.notes) L.push(`DESCRIPTION:${t(s.notes)}`);
    L.push('END:VEVENT');
  }
  return [...L, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

// Everything that enters the app from a file or shared storage is cleaned here.
const str = (v, n = 300) => typeof v === 'string' ? v.slice(0, n) : '';
const num = v => { const n = v === '' || v == null ? NaN : +v; return Number.isFinite(n) ? n : null; };
const id = v => /^[\w-]{1,64}$/.test(v) ? v : uid();
const pos = v => Math.max(0, num(v) || 0);
// `km` is how far off an estimated pin may be; 0 means someone placed it.
const off = v => Math.min(60, pos(v));
const pinned = s => hasPin(s) && inPH(s.lat, s.lng) ? s : { ...s, lat: null, lng: null, ...('km' in s ? { km: 0 } : {}) };
export const clean = {
  trip: t => t && isDate(t.start) && isDate(t.end) && t.end >= t.start ? { name: str(t.name, 80) || 'Our trip', start: t.start, end: t.end, budget: pos(t.budget), place: str(t.place, 120), ...pinned({ lat: num(t.lat), lng: num(t.lng) }), sample: !!t.sample } : null,
  people: p => ({ id: id(p.id), name: str(p.name, 40) || 'Someone' }),
  stops: s => isDate(s.date) ? pinned({ id: id(s.id), title: str(s.title, 120) || 'Untitled', cat: s.cat in CATS ? s.cat : 'other', date: s.date, start: isTime(s.start) ? s.start : '', end: isTime(s.start) && isTime(s.end) ? s.end : '', place: str(s.place, 160), lat: num(s.lat), lng: num(s.lng), km: off(s.km), cost: pos(s.cost), booked: !!s.booked, notes: str(s.notes, 2000) }) : null,
  expenses: e => ({ id: id(e.id), title: str(e.title, 120) || 'Expense', cat: e.cat in CATS ? e.cat : 'other', amount: pos(e.amount), date: isDate(e.date) ? e.date : '', payer: str(e.payer, 64), split: Array.isArray(e.split) ? e.split.filter(x => typeof x === 'string') : [], stopId: str(e.stopId, 64), partial: !!e.partial, transfer: !!e.transfer }),
  // Places the group added to the map themselves.
  spots: s => { const p = pinned({ id: id(s.id), name: str(s.name, 120) || 'Our place', place: str(s.place, 200), lat: num(s.lat), lng: num(s.lng), km: off(s.km), url: /^https:\/\//.test(s.url) ? str(s.url, 500) : '', notes: str(s.notes, 1000) }); return hasPin(p) ? p : null; },
  // `ref` points at a building in stays.js; without it, this is a place someone found and typed in.
  stays: s => pinned({ id: id(s.id), ref: str(s.ref, 40), name: str(s.name, 120) || 'A place to stay', url: /^https:\/\//.test(s.url) ? str(s.url, 1000) : '', price: pos(s.price), place: str(s.place, 160), lat: num(s.lat), lng: num(s.lng), km: off(s.km), kind: ['tower', 'beach', 'house'].includes(s.kind) ? s.kind : 'house', votes: Array.isArray(s.votes) ? s.votes.filter(x => typeof x === 'string').slice(0, 60) : [] }),
};
