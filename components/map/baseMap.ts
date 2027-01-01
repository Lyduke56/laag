// Leaflet over a local boundary file, so the islands draw with no tile server. OpenStreetMap streets fade in up close.
import L from 'leaflet';
import { landmarkArt } from '@/lib/art';
import { loadBarangays, loadData, loadFine, type LatLng, type NamedPlace } from '@/lib/geo';
import { calm } from '@/lib/motion';
import { km, SAME } from '@/lib/places';
import { HOME, REGION, SPOTS } from '@/lib/region';
import type { Place, Point } from '@/lib/types';

/** left, top, right, bottom in pixels on the map. */
export type Box = [number, number, number, number];
export const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

const esc = (v: string) => v.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** Markup for a marker. Leaflet takes a string, so names typed by people are escaped here. */
export const html = (parts: TemplateStringsArray, ...values: (string | number | Raw)[]) => parts.reduce((out, p, i) => { const v = values[i - 1]; return out + (v instanceof Raw ? v.markup : esc(String(v))) + p; });
/** Markup made by this app, passed through as it is. */
export class Raw { constructor(public markup: string) {} }
export const niche = (k?: string) => { const a = landmarkArt(k); return new Raw(a ? `<span class="niche" style="--w:${a.wash}" aria-hidden="true"><svg viewBox="0 0 64 64">${a.svg}</svg></span>` : ''); };
/** An icon drawn with CSS around a point, with no box of its own. */
export const pointIcon = (markup: string, className = '') => L.divIcon({ className, iconSize: [0, 0], html: markup });

// light-dark() tokens only resolve on an element, so read them through one.
function readPaint() {
  const probe = document.createElement('i'); probe.hidden = true; document.body.append(probe);
  const color = (n: string) => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
  const lines: [width: number, color: string][] = [[46, color('--water1')], [32, color('--water2')], [20, color('--water3')], [10, color('--water4')]];
  const paint = { land: color('--land'), coast: color('--coast'), far: color('--far'), sea: color('--sea'), border: color('--border'), net: color('--net'), lines };
  probe.remove(); return paint;
}

// Parts of Leaflet that its types leave out.
type CanvasInternals = { _fillStroke(ctx: CanvasRenderingContext2D, layer: L.Path): void; _reset(): void };
type LandOptions = L.PolylineOptions & { land?: 'near' | 'far' };
const drawPath = (L.Canvas.prototype as unknown as CanvasInternals)._fillStroke;

type Options = {
  /** Pixel boxes that names must avoid. */
  blocked?: () => Box[];
  /** The most town names to show. */
  labels?: number;
  /** Shows the landmark drawings, and hears about taps on them. */
  onSpot?: (p: Place) => void;
};
export type BaseMap = ReturnType<typeof baseMap>;

/** Sea, islands, stickers and names. */
export function baseMap(el: HTMLElement, { blocked = () => [], labels = 24, onSpot }: Options = {}) {
  let paint = readPaint(), flying = false, dead = false, streets = false;
  /** Whether every landmark is drawn, and the points whose own landmark is drawn either way. */
  let all = true, keepers: Point[] = [];
  const map = L.map(el, { minZoom: 6.5, maxZoom: 19, zoomSnap: .25, zoomControl: false, attributionControl: false, zoomAnimation: !calm, fadeAnimation: !calm });
  map.fitBounds(HOME, { animate: false });
  L.control.attribution({ prefix: false, position: 'topright' }).addTo(map).addAttribution('© OpenStreetMap, NAMRIA/PSA via OCHA, GeoNames');
  map.on('moveend', () => { flying = false; el.classList.remove('flying'); });
  // Up close the drawn islands step aside for the streets, which lie under them. Without a connection they stay.
  let good = 0, bad = 0;
  const street = (on: boolean) => { if (dead || on === streets) return; streets = on; el.classList.toggle('streets', on); detail(); label(); };
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { minZoom: 12, maxZoom: 19 })
    .on('loading', () => { good = bad = 0; }).on('tileload', () => { good++; }).on('tileerror', () => { bad++; })
    .on('load', () => street(map.getZoom() >= 12 && good > bad)).addTo(map);
  map.on('zoom', () => { if (map.getZoom() < 12) street(false); });

  // Fine lines that follow the coast, as on an engraved chart: each is a wide stroke with a narrower one of sea on top.
  class Sea extends L.Canvas {
    _fillStroke(ctx: CanvasRenderingContext2D, layer: L.Path) {
      const { land } = layer.options as LandOptions;
      if (!land) return drawPath.call(this as unknown as CanvasInternals, ctx, layer);
      if (land === 'far') { ctx.fillStyle = paint.far; ctx.fill('evenodd'); return; }
      const k = Math.min(1.25, Math.max(.3, (map.getZoom() - 3) / 5));
      ctx.lineJoin = ctx.lineCap = 'round';
      // In flight only the nearest line is drawn, to keep it smooth.
      for (const [w, c] of flying ? paint.lines.slice(-1) : paint.lines) { ctx.lineWidth = w * k + 1.8; ctx.strokeStyle = c; ctx.stroke(); ctx.lineWidth = w * k; ctx.strokeStyle = paint.sea; ctx.stroke(); }
      ctx.fillStyle = paint.land; ctx.fill('evenodd'); ctx.lineWidth = 1.1; ctx.strokeStyle = paint.coast; ctx.stroke();
    }
  }
  const renderer = new Sea({ padding: .5 });
  const names = L.layerGroup().addTo(map), shown = new Map<string, L.Marker>();
  let places: NamedPlace[] = [];
  /** The light coastline, the detailed one, the lands beyond, town lines, barangay lines and the chart's grid. */
  const parts: { land?: L.Polygon; close?: L.Polygon; far?: L.Polygon; borders?: L.Polyline; lanes?: L.Polyline; grid?: L.Polyline } = {};

  // Landmark drawings: as many as fit, most famous first. They stay put between moves so they do not flicker.
  const stickers = (used: Box[], open: (p: Place) => void) => {
    const z = map.getZoom(), px = z < 8.6 ? 34 : z < 10 ? 42 : 50, named = z >= 9.6, b = map.getBounds(), keep = new Set<string>();
    el.style.setProperty('--stk', `${px}px`); el.classList.toggle('named', named); el.classList.toggle('distant', z < 8.3);
    for (const [name, area, lat, lng, k] of SPOTS) {
      if (!k || !b.contains([lat, lng]) || (!all && !keepers.some(p => km(p, { lat, lng }) < SAME))) continue;
      const c = map.latLngToContainerPoint([lat, lng]), h = px * .64, w = named ? Math.max(h, name.length * 3.7) : px / 2 + 3, box: Box = [c.x - w, c.y - h, c.x + w, c.y + h + (named ? 16 : 0)];
      if (used.some(u => overlaps(box, u))) continue;
      used.push(box); keep.add(name);
      if (!shown.has(name)) shown.set(name, L.marker([lat, lng], { title: name, alt: name, zIndexOffset: -500, icon: pointIcon(html`<div class="landmark" style="--i:${keep.size}">${niche(k)}<b>${name}</b></div>`) }).on('click', () => open({ name, area, lat, lng, k })).addTo(map));
    }
    for (const [n, m] of shown) if (!keep.has(n)) { m.remove(); shown.delete(n); }
  };
  const label = () => {
    if (dead) return;
    names.clearLayers();
    const z = map.getZoom(), b = map.getBounds(), size = map.getSize(), used: Box[] = [...blocked(), [size.x - 250, 0, size.x, 26]];
    if (onSpot) stickers(used, onSpot);
    if (streets) return; // they carry their own names
    let n = 0;
    for (const [name, , lat, lng, rank] of places) {
      if (n >= labels) break;
      if ((rank === 2 && z < 11) || name.startsWith('Poblacion') || !b.contains([lat, lng])) continue;
      const c = map.latLngToContainerPoint([lat, lng]), w = name.length * 7 + 16, box: Box = [c.x - w / 2, c.y - 5, c.x + w / 2, c.y + 22];
      if (box[0] < 4 || box[2] > size.x - 4 || used.some(u => overlaps(box, u))) continue;
      used.push(box); n++;
      L.marker([lat, lng], { interactive: false, keyboard: false, zIndexOffset: -1000, icon: L.divIcon({ className: `town r${rank}`, iconSize: [w, 24], iconAnchor: [w / 2, 3], html: html`<i></i>${name}` }) }).addTo(names);
    }
  };

  const put = (l: L.Layer | undefined, on: boolean) => { if (!l || on === map.hasLayer(l)) return; if (on) l.addTo(map); else l.remove(); };
  const line = (d: LatLng[][], weight: number) => L.polyline(d, { renderer, interactive: false, weight, color: paint.border, smoothFactor: 1.2 });
  const island = (d: LatLng[][][], land: LandOptions['land'], weight: number, smoothFactor?: number) => L.polygon(d, { renderer, interactive: false, land, weight, ...(smoothFactor ? { smoothFactor } : {}) } as LandOptions);
  /** Swaps in town shapes and then barangay lines as the map comes closer. */
  const detail = () => {
    if (dead) return;
    const z = map.getZoom(), up = z >= 8.8 && !flying, down = z >= 11 && !flying && !streets;
    if (up && !parts.close) loadFine().then(d => { if (dead || parts.close) return; parts.close = island(d.land, 'near', 40, .6); parts.borders = line(d.borders, 1.4); detail(); }).catch(() => { /* the light coastline stays */ });
    if (down && !parts.lanes) loadBarangays().then(d => { if (dead || parts.lanes) return; parts.lanes = line(d.borders, .9); detail(); }).catch(() => { /* town lines stay */ });
    if (parts.close) { put(parts.close, up); put(parts.land, !up); put(parts.borders, up && !streets); }
    put(parts.lanes, down); parts.far?.bringToFront(); if (up) parts.borders?.bringToFront(); if (down) parts.lanes?.bringToFront();
  };
  const ready = loadData().then(d => {
    if (dead) return;
    parts.far = island(d.rest, 'far', 1).addTo(map);
    parts.land = island(d.region, 'near', 40, .8).addTo(map);
    // The half-degree grid of a chart, under everything.
    const net: LatLng[][] = []; for (let v = 8; v <= 13; v += .5) net.push([[v, 121], [v, 127]]); for (let v = 121; v <= 127; v += .5) net.push([[8, v], [13, v]]);
    parts.grid = L.polyline(net, { renderer, interactive: false, weight: 1, color: paint.net }).addTo(map).bringToBack();
    places = d.places; detail(); label();
    map.on('moveend resize', label).on('moveend', detail);
    // Long flights would run off the drawn area, so redraw a few times on the way.
    let last = 0;
    map.on('move', () => { const now = performance.now(); if (flying && now - last > 140) { last = now; (renderer as unknown as CanvasInternals)._reset(); } });
  });
  const fly = (to: L.LatLngBoundsExpression, opts: L.FitBoundsOptions = {}) => {
    if (dead) return;
    const b = L.latLngBounds(to as L.LatLngTuple[]), o = { maxZoom: 12, ...opts };
    if (calm) { map.fitBounds(b, { ...o, animate: false }); return; }
    el.classList.add('flying'); flying = true; detail(); map.flyToBounds(b, { duration: 1.1, easeLinearity: .3, ...o });
  };
  // Dragged out to open sea: bring the islands back.
  map.on('dragend', () => { if (!map.getBounds().intersects([[REGION.south, REGION.west], [REGION.north, REGION.east]])) fly(HOME); });

  const theme = () => { paint = readPaint(); parts.far?.redraw(); parts.land?.redraw(); parts.close?.redraw(); for (const l of [parts.borders, parts.lanes]) l?.setStyle({ color: paint.border }); parts.grid?.setStyle({ color: paint.net }); };
  const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', theme);
  const ro = new ResizeObserver(() => map.invalidateSize({ pan: false })); ro.observe(el);
  /** Shows every landmark, or only those at the points given. */
  const landmarks = (every: boolean, at: Point[] = []) => { all = every; keepers = at; };
  return { map, ready, fly, label, landmarks, isDead: () => dead, destroy() { dead = true; mo.disconnect(); ro.disconnect(); mq.removeEventListener('change', theme); map.remove(); } };
}

/** The pin under a place field, and an estimated pin's circle of doubt. */
export const pinIcon = () => pointIcon('<div class="pin on" style="--c:var(--accent);--i:0"><b></b></div>');
export const ring = (at: LatLng, km: number, color: string, options: L.CircleOptions = {}) => L.circle(at, { radius: km * 1000, interactive: false, className: 'ringed', color, weight: 1.25, fillColor: color, fillOpacity: .06, ...options });
