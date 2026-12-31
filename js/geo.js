// The map data and questions about it: what is here, what is this place called, is it in the region. No Leaflet, no DOM.
import { fold, hasPin, km } from './logic.js';
import { REGION, SPOTS } from './region.js';

const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });

const flip = r => r.map(([x, y]) => [y, x]);
// Three levels of detail: a light coastline that is quick to redraw in flight, town shapes up close, barangays closer still.
let data, fine, bgy;
export const loadData = () => data ||= Promise.all([json('data/land.json'), json('data/places.json')]).then(([land, places]) => ({ ...land, places }));
// Slivers between town shapes look like tiny lakes; keep only real holes.
const hole = r => Math.abs(r.reduce((n, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return n + x * v - u * y; }, 0)) / 2;
const mesh = (t, o) => topojson.mesh(t, o, (a, b) => a !== b).coordinates.map(flip);
export const loadFine = () => fine ||= json('data/towns.json').then(t => ({ land: topojson.merge(t, t.objects.muni.geometries).coordinates.map(p => p.filter((r, i) => !i || hole(r) > .004).map(flip)), borders: mesh(t, t.objects.muni) }));
/** A barangay's outlines and the box around them. The box rules out nearly every barangay without tracing it. */
const shape = f => {
  const rings = (f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.coordinates || []).map(p => p[0].map(([x, y]) => [y, x]));
  let s = 90, n = -90, w = 180, e = -180;
  for (const r of rings) for (const [y, x] of r) { if (y < s) s = y; if (y > n) n = y; if (x < w) w = x; if (x > e) e = x; }
  return { properties: f.properties, rings, s, n, w, e };
};
export const loadBarangays = () => bgy ||= json('data/barangays.json').then(t => ({ borders: mesh(t, t.objects.bgy), list: topojson.feature(t, t.objects.bgy).features.map(shape) }));

let index;
/** The group's own places first, then landmarks, towns and barangays. Places near `near` beat far ones with the same name. */
export async function searchPlaces(q, near, own = []) {
  const { places } = await loadData(), f = fold(q).trim();
  if (f.length < 2) return [];
  index ||= [...SPOTS.map(([n, p, a, o, k]) => ({ name: n, area: p, lat: a, lng: o, k, rank: 0 })), ...places.map(p => ({ name: p[0], area: p[1], lat: p[2], lng: p[3], rank: p[4] }))].map(p => ({ ...p, f: fold(`${p.name} ${p.area}`) }));
  const mine = own.map(s => ({ name: s.name, area: s.place, lat: s.lat, lng: s.lng, km: s.km, own: true, rank: -1, f: fold(`${s.name} ${s.place}`) }));
  const words = f.split(/[\s,]+/).filter(Boolean), hits = [];
  [...mine, ...index].forEach((p, i) => { if (!words.every(w => (' ' + p.f).includes(' ' + w))) return; hits.push([(p.f.startsWith(words[0]) ? 0 : 2) + p.rank * .6 - (hasPin(near) && km(near, p) < 40 ? .9 : 0), i, p]); });
  return hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 6).map(h => h[2]);
}

const inRing = (r, la, ln) => { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [y, x] = r[i], [v, u] = r[j]; if ((y > la) !== (v > la) && ln < (u - x) * (la - y) / (v - y) + x) k = !k; } return k; };
/** True on Cebu or Bohol land, or within about 12 km of it, so islets and dive sites count. */
export async function inRegion(lat, lng) {
  if (lat < REGION.south || lat > REGION.north || lng < REGION.west || lng > REGION.east) return false;
  const { region, rest } = await loadData();
  if (region.some(p => inRing(p[0], lat, lng))) return true;
  return !rest.some(p => inRing(p[0], lat, lng)) && region.some(p => p[0].some(([y, x]) => Math.abs(y - lat) < .11 && Math.abs(x - lng) < .11));
}
/** The barangay a point falls in, as { n: name, m: town }, or null at sea. */
export const barangayAt = async (lat, lng) => (await loadBarangays()).list.find(f => lat >= f.s && lat <= f.n && lng >= f.w && lng <= f.e && f.rings.some(r => inRing(r, lat, lng)))?.properties || null;
/** "Lahug, Cebu City" for a point, or '' at sea. */
export async function nameAt(lat, lng) { const p = await barangayAt(lat, lng); return p ? `${p.n}, ${p.m}` : ''; }
/** Middle and rough radius (km) of every barangay, keyed "name|town". */
let sizes;
export const barangaySizes = () => sizes ||= loadBarangays().then(({ list }) => new Map(list.map(f => {
  const r = [...f.rings].sort((a, b) => b.length - a.length)[0] || [], ys = r.map(p => p[0]), xs = r.map(p => p[1]), lat = (Math.min(...ys) + Math.max(...ys)) / 2, lng = (Math.min(...xs) + Math.max(...xs)) / 2;
  return [`${f.properties.n}|${f.properties.m}`, { name: f.properties.n, town: f.properties.m, lat, lng, r: Math.max(.25, km({ lat, lng }, { lat: Math.max(...ys), lng: Math.max(...xs) }) * .8) }];
})));
