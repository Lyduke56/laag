// The map data and questions about it: what is here, what is this place called, is it in the region. No Leaflet, no DOM.
import { feature, merge, mesh as meshOf } from 'topojson-client';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { hasPin, km } from './places';
import { REGION, SPOTS } from './region';
import { fold } from './text';
import type { MaybePoint, Place, Point, Spot } from './types';

export type LatLng = [lat: number, lng: number];
type Ring = LatLng[];
/** rank: 1 town, 2 barangay. */
export type NamedPlace = [name: string, area: string, lat: number, lng: number, rank: number];
type MapData = { region: Ring[][]; rest: Ring[][]; places: NamedPlace[] };
type Barangay = { name: string; town: string; rings: Ring[]; s: number; n: number; w: number; e: number };
type Towns = Topology<{ muni: GeometryCollection }>;
type Barangays = Topology<{ bgy: GeometryCollection<{ n: string; m: string }> }>;

const json = async <T>(file: string): Promise<T> => { const r = await fetch(`/data/${file}`); if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.json(); };
/** Loads once and keeps the result. A failed load is forgotten, so the next caller tries again. */
function once<T>(load: () => Promise<T>) { let p: Promise<T> | undefined; return () => p ??= load().catch(e => { p = undefined; throw e; }); }

const flip = (r: number[][]) => r.map(([x, y]): LatLng => [y, x]);
// Three levels of detail: a light coastline that is quick to redraw in flight, town shapes up close, barangays closer still.
export const loadData = once(async (): Promise<MapData> => { const [land, places] = await Promise.all([json<Omit<MapData, 'places'>>('land.json'), json<NamedPlace[]>('places.json')]); return { ...land, places }; });
// Slivers between town shapes look like tiny lakes; keep only real holes.
const hole = (r: Ring) => Math.abs(r.reduce((n, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return n + x * v - u * y; }, 0)) / 2;
const mesh = (t: Topology, o: GeometryCollection) => meshOf(t, o, (a, b) => a !== b).coordinates.map(flip);
export const loadFine = once(async () => {
  const t = await json<Towns>('towns.json');
  return { land: merge(t, t.objects.muni.geometries as Parameters<typeof merge>[1]).coordinates.map(p => p.map(flip).filter((r, i) => !i || hole(r) > .004)), borders: mesh(t, t.objects.muni) };
});
/** A barangay's outlines and the box around them. The box rules out nearly every barangay without tracing it. */
const shape = (f: Feature<Polygon | MultiPolygon | null, { n: string; m: string }>): Barangay => {
  const rings = (f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.coordinates || []).map(p => flip(p[0]));
  let s = 90, n = -90, w = 180, e = -180;
  for (const r of rings) for (const [y, x] of r) { if (y < s) s = y; if (y > n) n = y; if (x < w) w = x; if (x > e) e = x; }
  return { name: f.properties.n, town: f.properties.m, rings, s, n, w, e };
};
export const loadBarangays = once(async () => {
  const t = await json<Barangays>('barangays.json');
  return { borders: mesh(t, t.objects.bgy), list: feature(t, t.objects.bgy).features.map(f => shape(f as Parameters<typeof shape>[0])) };
});

type Entry = Place & { rank: number; f: string };
let index: Entry[] | undefined;
/** The group's own places first, then landmarks, towns and barangays. Places near `near` beat far ones with the same name. */
export async function searchPlaces(q: string, near?: Partial<MaybePoint> | null, own: Spot[] = []): Promise<Place[]> {
  const { places } = await loadData(), f = fold(q).trim();
  if (f.length < 2) return [];
  index ??= [...SPOTS.map(([n, p, a, o, k]) => ({ name: n, area: p, lat: a, lng: o, k, rank: 0 })), ...places.map(p => ({ name: p[0], area: p[1], lat: p[2], lng: p[3], rank: p[4] }))].map(p => ({ ...p, f: fold(`${p.name} ${p.area}`) }));
  const mine: Entry[] = own.map(s => ({ name: s.name, area: s.place, lat: s.lat, lng: s.lng, km: s.km, own: true, rank: -1, f: fold(`${s.name} ${s.place}`) }));
  const words = f.split(/[\s,]+/).filter(Boolean), hits: [score: number, order: number, place: Entry][] = [];
  [...mine, ...index].forEach((p, i) => { if (!words.every(w => (' ' + p.f).includes(' ' + w))) return; hits.push([(p.f.startsWith(words[0]) ? 0 : 2) + p.rank * .6 - (hasPin(near) && km(near, p) < 40 ? .9 : 0), i, p]); });
  return hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 6).map(h => h[2]);
}

const inRing = (r: Ring, la: number, ln: number) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [y, x] = r[i], [v, u] = r[j]; if ((y > la) !== (v > la) && ln < (u - x) * (la - y) / (v - y) + x) k = !k; } return k; };
/** True on Cebu or Bohol land, or within about 12 km of it, so islets and dive sites count. */
export async function inRegion(lat: number, lng: number) {
  if (lat < REGION.south || lat > REGION.north || lng < REGION.west || lng > REGION.east) return false;
  const { region, rest } = await loadData();
  if (region.some(p => inRing(p[0], lat, lng))) return true;
  return !rest.some(p => inRing(p[0], lat, lng)) && region.some(p => p[0].some(([y, x]) => Math.abs(y - lat) < .11 && Math.abs(x - lng) < .11));
}
/** The barangay a point falls in, or null at sea. */
export const barangayAt = async (lat: number, lng: number) => (await loadBarangays()).list.find(f => lat >= f.s && lat <= f.n && lng >= f.w && lng <= f.e && f.rings.some(r => inRing(r, lat, lng))) ?? null;
/** "Lahug, Cebu City" for a point, or '' at sea. */
export async function nameAt(lat: number, lng: number) { const p = await barangayAt(lat, lng); return p ? `${p.name}, ${p.town}` : ''; }
/** Rough radius (km) of every barangay, keyed "name|town". */
export const barangaySizes = once(async () => new Map((await loadBarangays()).list.map(f => {
  const r = [...f.rings].sort((a, b) => b.length - a.length)[0] || [], ys = r.map(p => p[0]), xs = r.map(p => p[1]);
  const top: Point = { lat: Math.max(...ys), lng: Math.max(...xs) }, middle: Point = { lat: (Math.min(...ys) + top.lat) / 2, lng: (Math.min(...xs) + top.lng) / 2 };
  return [`${f.name}|${f.town}`, Math.max(.25, km(middle, top) * .8)];
})));
