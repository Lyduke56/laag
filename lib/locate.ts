// Works out roughly where a place is from what people know about it: "10 min walk from Alona Beach, Tawala",
// "2 km north of Moalboal", "between Loboc and Bilar". Pure: covered by test/locate.test.ts.
// Every answer is a circle, { lat, lng, km, why, by }: somewhere within `km` of the point. `by` is the known place it leans on.
import type { NamedPlace } from './geo';
import { dist, hasPin, km } from './places';
import type { Landmark } from './region';
import type { Building } from './buildings';
import { isBohol } from './region';
import { fold } from './text';
import type { MaybePoint, Point } from './types';

/** Something that can be recognised in a sentence. rank: 0 landmark, 1 town, 2 barangay. `r` is its radius in km. */
export type Known = Point & { name: string; area: string; rank: number; r?: number };
type Entry = Known & { t: string[] };
export type Index = Map<string, Entry[]>;
/** The place is somewhere within `km` of the point. `by` is the known place it leans on. */
export type Clue = Point & { km: number; why: string; by: string };
type Circle = Point & { km: number; why: string[]; ring?: number; area?: boolean };
type Mark = Circle & { e: Known; used?: boolean };

const TOWN = 4, BARANGAY = 1.3; // usual radius in km, when the real shape is not at hand
const words = (s: string) => fold(s).replace(/(\d)\.(\d)/g, '$1_$2').replace(/[^a-z0-9_]+/g, ' ').trim().split(' ').filter(Boolean);
// Tabunok or Tabunoc: names are matched with c and k treated alike.
const sound = (w: string) => w.replace(/c(?!h)/g, 'k');
const bare = (s: string) => words(s.replace(/^(barangay|brgy\.?|bgy\.?)\s+/i, '').replace(/\s+city$/i, '')).join(' ');

// Other names people use for the landmarks in region.ts.
const ALSO: Record<string, string[]> = {
  'Cebu IT Park': ['it park'], 'Alona Beach': ['alona'], 'Panagsama Beach': ['panagsama'], 'White Beach, Basdaku': ['basdaku', 'white beach'], 'Ayala Center Cebu': ['ayala', 'ayala center'], 'SM City Cebu': ['sm city', 'sm cebu'],
  'SM Seaside City': ['sm seaside', 'seaside city'], 'Fuente Osmeña Circle': ['fuente', 'fuente osmena'], "Magellan's Cross and Basilica": ['magellan s cross', 'magellans cross', 'basilica'], 'Mactan-Cebu Airport': ['mactan airport', 'cebu airport'],
  'Bohol-Panglao Airport': ['panglao airport', 'bohol airport'], 'Mactan Newtown': ['newtown'], 'Tops Lookout': ['tops'], 'Oslob Whale Sharks': ['whale shark', 'whale sharks'], 'Kawasan Falls': ['kawasan'], 'Tumalog Falls': ['tumalog'],
  'Temple of Leah': ['leah temple'], 'Simala Shrine': ['simala'], 'Hinagdanan Cave': ['hinagdanan'], 'Sumilon Island': ['sumilon'], 'Malapascua Island': ['malapascua'], 'Olango Island': ['olango'], 'Kota Beach': ['kota'],
  'Cebu South Bus Terminal': ['south bus terminal'], 'Colon Street': ['colon'], 'CIT-U': ['cit university', 'citu'], 'Dumaluan Beach': ['dumaluan'], 'Tagbilaran Port': ['tagbilaran city port', 'tagbilaran pier'], '10,000 Roses': ['10000 roses'],
};
const WIDE: Record<string, number> = { 'Olango Island': 3.5, 'Malapascua Island': 1.4, 'Loboc River': 1.5, 'Chocolate Hills': 1.2, 'Santiago Bay': .6 };

/** Everything that can be recognised in a sentence, by first word. */
export function buildIndex(places: NamedPlace[], spots: Landmark[], buildings: Building[] = []): Index {
  const map: Index = new Map(), add = (text: string, e: Known) => { const t = words(text).map(sound); if (!t.length) return; const list = map.get(t[0]); if (list) list.push({ ...e, t }); else map.set(t[0], [{ ...e, t }]); };
  for (const [name, area, lat, lng] of spots) { const e = { name, area, lat, lng, rank: 0, r: WIDE[name] || .2 }; for (const n of [name, ...(ALSO[name] || [])]) add(n, e); }
  for (const b of buildings) add(b.name, { name: b.name, area: b.area, lat: b.lat, lng: b.lng, rank: 0, r: .15 });
  for (const [name, area, lat, lng, rank] of places) { const e = { name, area, lat, lng, rank }; add(name, e); if (rank === 1 && / City$/.test(name) && name !== 'Cebu City') add(name.replace(/ City$/, ''), e); }
  return map;
}

const COMPASS: Record<string, number> = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315 };
const move = (p: Point, bearing: number, d: number): Point => { const a = bearing * Math.PI / 180; return { lat: p.lat + d * Math.cos(a) / 111.2, lng: p.lng + d * Math.sin(a) / (111.2 * Math.cos(p.lat * Math.PI / 180)) }; };
const toward = (p: Point, q: Point, d: number): Point => { const all = km(p, q), f = all ? Math.min(1, d / all) : 0; return { lat: p.lat + (q.lat - p.lat) * f, lng: p.lng + (q.lng - p.lng) * f }; };
/** Two circles that should both hold the place: the smaller one counts for more. */
const merge = <T extends Circle>(a: T, b: Circle): T => { const u = 1 / a.km ** 2, v = 1 / b.km ** 2, at = { lat: (a.lat * u + b.lat * v) / (u + v), lng: (a.lng * u + b.lng * v) / (u + v) }; return { ...a, ...at, km: Math.max(Math.min(a.km, b.km) * .9, km(a, b) / 2), why: [...a.why, ...b.why] }; };

const DIST = /\b(\d+(?:_\d+)?) ?(km|kms|kilomet\w+|m|met\w+)\b/, TIME = /\b(\d+)(?: (?:to )?(\d+))? ?(?:min|mins|minute|minutes|minutos)\b/, DIR = /\b(north ?east|north ?west|south ?east|south ?west|north|south|east|west)(?:ern)?\b/;
// English, with the Cebuano and Tagalog people mix in.
const TOUCH = /\b(beside|next|across|opposite|front|behind|back|inside|corner|above|below|tapad|atbang|likod|luyo|katabi|tabi|tapat|harap)\b/, NEAR = /\b(near|nearby|close|around|by|off|along|past|duol|malapit|walking distance)\b/;

// Barangay names that are also everyday words (house, bridge, night, point, shore, mango).
const COMMON = new Set(['bahay', 'tulay', 'gabi', 'punta', 'baybay', 'manga', 'campo', 'lawis', 'patag', 'bukid']);

/** What the words just before (or after) a known name say about how far off the place is. */
function relate(text: string, e: Known, r: number): Circle {
  const m = text.match(DIST), t = text.match(TIME), dir = text.match(DIR)?.[1].replace(' ', ''), n = e.rank === 2 ? `${e.name}, ${e.area}` : e.name;
  const mins = t && (t[2] ? (+t[1] + +t[2]) / 2 : +t[1]), pace = /walk|foot|lakaw|lakad/.test(text) ? .075 : /drive|ride|car|motor|tricycle|habal|grab|van|bus|jeep/.test(text) ? .4 : .25;
  const d = m ? +m[1].replace('_', '.') / (m[2][0] === 'k' ? 1 : 1000) : mins ? mins * pace : 0;
  if (d && d < 80) return dir ? { ...move(e, COMPASS[dir], d), km: Math.max(.25, d * .35) + (e.rank ? r * .3 : 0), why: [`about ${dist(d)} ${dir} of ${n}`] } : { lat: e.lat, lng: e.lng, km: d * 1.15 + .1, ring: d, why: [`about ${dist(d)} from ${n}`] };
  if (dir && /\bof( the)?$/.test(text)) { const far = [.7, 3, 1][e.rank]; return { ...move(e, COMPASS[dir], far), km: far * .9, why: [`${dir} of ${n}`] }; }
  // In "behind the store near Alona Beach", the word closest to the name is the one about it.
  const size = e.r ?? .2;
  const lastOf = (re: RegExp) => Math.max(-1, ...[...text.matchAll(new RegExp(re, 'g'))].map(x => x.index ?? -1)), touch = lastOf(TOUCH), by = lastOf(NEAR);
  if (e.rank) { const out = /\b(near|nearby|close to|outside|duol sa|malapit sa)( the)?$/.test(text); return { lat: e.lat, lng: e.lng, km: out ? r * 1.25 : r, area: true, why: [`${out ? 'near' : 'in'} ${n}`] }; }
  return touch > by ? { lat: e.lat, lng: e.lng, km: .15 + size, why: [`beside ${n}`] } : { lat: e.lat, lng: e.lng, km: (by >= 0 ? .7 : .4) + size, why: [`near ${n}`] };
}

/** A known name heard in the text: words `i` to `end`, everything it could mean, and how it was said. */
type Heard = { i: number; end: number; list: Entry[]; said: boolean; long: boolean; led: boolean; pick?: Known | null; pair?: Known };

/** Finds every known name in the words, taking the longest match at each position. */
function hear(t: string[], index: Index): Heard[] {
  const heard = t.map(sound), found: Heard[] = [];
  for (let i = 0; i < t.length; i++) {
    const hits = (index.get(heard[i]) || []).filter(e => e.t.every((w, k) => heard[i + k] === w)); if (!hits.length) continue;
    const n = Math.max(...hits.map(e => e.t.length)), list = hits.filter(e => e.t.length === n);
    // "Rizal Avenue" is a street, not barangay Rizal.
    if (list[0].rank && /^(st|street|ave|avenue|road|rd|drive|highway|ext|extension)$/.test(t[i + n] || '')) { i += n - 1; continue; }
    found.push({ i, end: i + n, list, said: /^(brgy|barangay|bgy|sitio)$/.test(t[i - 1] || ''), long: t.slice(i, i + n).join('').length > 5, led: /^(in|at|sa|near|from|taga)$/.test(t[i - 1] || '') && !COMMON.has(t[i]) });
    i += n - 1;
  }
  return found;
}

/** Settles which of the places sharing a name was meant, from the other names around it. Sets `pick`. */
function choose(found: Heard[], t: string[], near?: Point | null) {
  const cebu = t.includes('cebu'), bohol = t.includes('bohol');
  const side = (list: Entry[]) => { const f = cebu === bohol ? list : list.filter(e => isBohol(e) === bohol); return f.length ? f : list; };
  const closest = (list: Entry[], p: Point | null | undefined, max: number): Entry | undefined => p ? list.map((e): [number, Entry] => [km(p, e), e]).filter(x => x[0] <= max).sort((a, b) => a[0] - b[0])[0]?.[1] : undefined;
  const ranked = (f: Heard, rank: number) => f.list.filter(e => e.rank === rank);
  for (const f of found) {
    const rest = found.filter(x => x !== f), others = rest.flatMap(x => ranked(x, 1).map(e => bare(e.name))), full = rest.flatMap(x => x.list.map(e => e.name)), towns = side(ranked(f, 1));
    // "Danao, Panglao" is the barangay in Panglao, not the town of Danao.
    const mark = f.list.find(e => e.rank === 0), inTown = side(ranked(f, 2).filter(e => others.includes(bare(e.area)))).sort((a, b) => +full.includes(b.area) - +full.includes(a.area))[0];
    if (inTown && (!mark || km(mark, inTown) > 12)) f.pick = inTown;
    else if (mark) f.pick = mark;
    else f.pick = f.said ? null : towns.length > 1 ? closest(towns, near, 60) || towns[0] : towns[0];
  }
  const firm = found.find(f => f.pick?.rank === 0)?.pick || found.find(f => f.pick)?.pick;
  for (const f of found) {
    if (f.pick) continue;
    const list = side(ranked(f, 2));
    if (f.said || f.long) f.pick = list.length === 1 ? list[0] : closest(list, firm, 15) || closest(list, near, 20);
    else f.pick = closest(list, firm, 6) || (f.led ? closest(list, near, 10) : null);
  }
  // Two towns share this name: take the one the named barangay is in.
  for (const f of found) {
    const name = f.pick?.rank === 1 && bare(f.pick.name); if (!name) continue;
    const b = found.find(x => x.pick?.rank === 2 && bare(x.pick.area) === name)?.pick;
    if (b) f.pick = closest(ranked(f, 1), b, 200) || f.pick;
  }
}

/** One circle for each known name, from the words before it. */
function measure(found: Heard[], t: string[], size: (barangay: Known) => number): Mark[] {
  const known = found.filter((f): f is Heard & { pick: Known } => !!f.pick), marks: Mark[] = []; let prev = 0;
  known.forEach((f, i) => {
    const e = f.pick, r = e.rank === 2 ? size(e) : e.rank ? TOWN : e.r ?? .2, next = known[i + 1], last = known[i - 1];
    let before = t.slice(prev, f.i).join(' '); prev = f.end;
    if (/\bbetween$/.test(before) && next && /^(and|&|or)?$/.test(t.slice(f.end, next.i).join(' '))) f.pair = next.pick;
    if (last?.pair) { const a = last.pick; marks.pop(); marks.push({ e, lat: (a.lat + e.lat) / 2, lng: (a.lng + e.lng) / 2, km: Math.max(.3, km(a, e) * .35), why: [`between ${a.name} and ${e.name}`] }); return; }
    if (!i && !next && !DIST.test(before) && !TIME.test(before)) { const after = t.slice(f.end).join(' '); if (DIST.test(after) || TIME.test(after)) before = `${before} ${after}`.trim(); }
    marks.push({ e, ...relate(before, e, r) });
  });
  return marks;
}

/** Joins the circles that agree. */
function combine(marks: Mark[]): Mark[] {
  const towns = marks.filter(m => m.area && m.e.rank === 1), brgys = marks.filter(m => m.area && m.e.rank === 2), points = marks.filter(m => !m.area).sort((a, b) => a.km - b.km), out: Mark[] = [];
  for (const p of points) {
    let c = p; const b = brgys.find(x => km(x, p) < x.km + p.km + 1);
    // A distance from a landmark plus the barangay it is in gives a direction as well.
    if (b && p.ring && km(p, b) > .15) c = { e: p.e, ...toward(p, b, p.ring), km: Math.max(.3, p.ring * .6), why: [...p.why, ...b.why] };
    else if (b) c = merge(p, b);
    if (b) b.used = true;
    const same = out.find(o => km(o, c) < o.km + c.km);
    if (same) Object.assign(same, merge(same, c)); else out.push(c);
  }
  for (const b of brgys) if (!b.used && !out.some(o => km(o, b) < b.km)) out.push(b);
  // A named town far from the landmark wins: the landmark was probably another with the same name.
  for (const w of towns) {
    if (brgys.some(b => bare(b.e.area) === bare(w.e.name))) continue;
    if (!out.length) out.push(w); else if (out.every(o => km(o, w) > 18)) out.unshift(w);
  }
  return out;
}

/**
 * Up to three circles, best first; [] when nothing in the text is known.
 * near: a point the trip is about, used only to choose between places with the same name.
 * size: (barangay) => its radius in km.
 */
export function readClues(text: string, index: Index, { near, size = () => BARANGAY }: { near?: Partial<MaybePoint> | null; size?: (barangay: Known) => number } = {}): Clue[] {
  const t = words(text), found = hear(t, index);
  choose(found, t, hasPin(near) ? near : null);
  return combine(measure(found, t, size)).slice(0, 3).map(({ lat, lng, km: k, why, e }) => ({ lat, lng, by: e.name, km: Math.round(k * 100) / 100, why: [...new Set(why)].join(', ').replace(/^./, c => c.toUpperCase()) }));
}
