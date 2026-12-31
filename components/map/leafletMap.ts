// The big map: routes, numbered pins, price tags and the group's own places, on top of baseMap.
import L from 'leaflet';
import { landmarkArt, MINE } from '@/lib/art';
import type { LatLng } from '@/lib/geo';
import { calm } from '@/lib/motion';
import { hasPin, km } from '@/lib/places';
import { HOME } from '@/lib/region';
import type { MaybePoint, Place, Point, Spot, Stop } from '@/lib/types';
import { baseMap, html, overlaps, pointIcon, Raw, ring, type Box } from './baseMap';

type PathInternals = L.Polyline & { _map: L.Map; _renderer: { _setPath(layer: L.Path, d: string): void } };
/** A gently bowed line through stops, drawn as true curves. It shows order, not the road taken. */
class Bow extends L.Polyline {
  _updatePath() {
    const { _map: map, _renderer: renderer } = this as unknown as PathInternals, f = (n: number) => n.toFixed(1);
    const p = (this.getLatLngs() as L.LatLng[]).map(q => map.project(q).subtract(map.getPixelOrigin())); let d = '';
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], x = (a.x + b.x) / 2 + (b.y - a.y) * .16, y = (a.y + b.y) / 2 - (b.x - a.x) * .16;
      d += `${d ? '' : `M${f(a.x)} ${f(a.y)}`}Q${f(x)} ${f(y)} ${f(b.x)} ${f(b.y)}`;
    }
    renderer._setPath(this, d || 'M0 0');
  }
}

export type MapStop = Pick<Stop, 'id' | 'title' | 'lat' | 'lng' | 'km'>;
export type DayGroup = { color: string; active: boolean; stops: MapStop[] };
export type PriceTag = Point & { id: string; name: string; tag: string; saved: boolean };
type Options = {
  /** Room the panel takes, as [left, bottom] in pixels. */
  room: () => [number, number];
  onPick: (stopId: string) => void;
  onHome: (id: string) => void;
  onSpot: (p: Place) => void;
  onOwn: (s: Spot) => void;
  onHover: (id: string) => void;
};
export type TripMapApi = ReturnType<typeof tripMap>;

const SEAS: [name: string, lat: number, lng: number, turn: number][] = [['Tañon Strait', 10.12, 123.26, -62], ['Bohol Sea', 9.43, 124.3, 0], ['Camotes Sea', 10.47, 124.33, -58], ['Visayan Sea', 11.36, 123.42, 0], ['Cebu Strait', 9.86, 123.72, -52]];
const BOATS: LatLng[] = [[10.1, 123.94], [10.62, 124.17], [9.4, 123.98], [10.88, 123.6]];
const ownNiche = new Raw(`<span class="niche own" aria-hidden="true"><svg viewBox="0 0 24 24">${MINE}</svg></span>`);
const boat = new Raw(`<svg class="plainart" width="24" height="24" viewBox="0 0 64 64" aria-hidden="true">${landmarkArt('boat')?.svg}</svg>`);
const pinned = (g: DayGroup) => g.stops.filter(hasPin);

export function tripMap(el: HTMLElement, { room, onPick, onHome, onSpot, onOwn, onHover }: Options) {
  /** What names keep clear of. `wide` and `top` are pixels around the point. */
  let pins: { at: LatLng; wide?: number; top?: number }[] = [], ownAt: LatLng[] = [];
  let homes: { m: L.Marker }[] | null = null;
  // What is drawn now, so the map only redraws when something visible changed and only moves when places did.
  let drawn = '', drawnOwn = '', where = '', first = true, selected = '';
  let around = () => {};
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const pad = (): L.FitBoundsOptions => { const [left, bottom] = room(); return { paddingTopLeft: [left + 48, 60], paddingBottomRight: [56, bottom + 40] }; };
  const base = baseMap(el, {
    onSpot,
    blocked: () => {
      const [left, bottom] = room(), { x, y } = map.getSize(), at = (p: LatLng) => map.latLngToContainerPoint(p);
      const out = pins.map((p): Box => { const c = at(p.at), w = p.wide || 20; return [c.x - w, c.y - (p.top || 52), c.x + w, c.y + (p.wide ? 26 : 4)]; });
      for (const p of ownAt) { const c = at(p); out.push([c.x - 18, c.y - 40, c.x + 18, c.y + 24]); }
      if (left) out.push([0, 0, left, y]); if (bottom) out.push([0, y - bottom, x, y]); return out;
    },
  });
  const { map } = base, layer = L.layerGroup().addTo(map), ours = L.layerGroup().addTo(map), svg = L.svg({ padding: .5 }).addTo(map);
  /** Once the islands are drawn, or have failed to load, and the map is still here. */
  const settled = (f: () => void) => { const run = () => { if (!base.isDead()) f(); }; base.ready.then(run, run); };

  // The seas by name, and a few little boats. The boats only bob; they are not ferries.
  for (const [name, lat, lng, turn] of SEAS) L.marker([lat, lng], { interactive: false, keyboard: false, zIndexOffset: -950, icon: pointIcon(html`<span style="--t:${turn}deg">${name}</span>`, 'seaname') }).addTo(map);
  BOATS.forEach((at, i) => L.marker(at, { interactive: false, keyboard: false, zIndexOffset: -900, icon: pointIcon(html`<div style="--i:${i}">${boat}</div>`, 'sail') }).addTo(map));

  function route(stops: (MapStop & Point)[], color: string, active: boolean, delay: number) {
    const at = stops.filter((s, i) => !i || km(stops[i - 1], s) > .05); if (at.length < 2) return;
    const draw = (o: L.PolylineOptions) => new Bow(at.map((s): LatLng => [s.lat, s.lng]), { renderer: svg, interactive: false, noClip: true, ...o }).addTo(layer);
    if (!active) { draw({ color, weight: 1.5, opacity: .4 }); return; }
    const lines = [draw({ color: 'var(--casing)', weight: 6, opacity: .85 }), draw({ color, weight: 2.25 })];
    if (calm) return;
    for (const l of lines) {
      const p = l.getElement() as SVGPathElement | undefined, n = p?.getTotalLength?.() || 0; if (!p || !n) continue;
      p.animate([{ strokeDasharray: `${n}`, strokeDashoffset: n }, { strokeDasharray: `${n}`, strokeDashoffset: 0 }], { duration: 1100, delay, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'backwards' });
    }
  }
  const doubt = (s: Point & { km: number }, color: string, to: L.LayerGroup) => { if (s.km > .15) ring([s.lat, s.lng], s.km, color, { renderer: svg }).addTo(to); };

  // Price tags that would overlap shrink to dots; the nearest places keep their price.
  const tidy = () => {
    // Names of the group's places give way to each other the same way.
    const names: [x: number, y: number, half: number][] = [];
    ours.eachLayer(m => {
      const e = m instanceof L.Marker ? m.getElement()?.querySelector<HTMLElement>('.ours b') : null; if (!e) return;
      const c = map.latLngToContainerPoint((m as L.Marker).getLatLng()), w = (e.textContent ?? '').length * 4 + 6, hit = names.some(([x, y, v]) => Math.abs(x - c.x) < v + w && Math.abs(y - c.y) < 24);
      e.hidden = hit; if (!hit) names.push([c.x, c.y, w]);
    });
    if (!homes) return; const used: Box[] = [];
    for (const { m } of homes) {
      const c = map.latLngToContainerPoint(m.getLatLng()), box: Box = [c.x - 28, c.y - 33, c.x + 28, c.y - 2], hit = used.some(u => overlaps(box, u));
      m.getElement()?.firstElementChild?.classList.toggle('mini', hit); if (!hit) used.push(box);
    }
  };
  map.on('moveend', tidy);

  const mark = (id: string, cls: 'on' | 'hover') => { for (const p of el.querySelectorAll<HTMLElement>('[data-ids]')) p.classList.toggle(cls, !!id && !!p.dataset.ids?.split(' ').includes(id)); };
  const fit = (spots: LatLng[], home?: Partial<MaybePoint> | null) => {
    const to = !spots.length && hasPin(home) ? [[home.lat, home.lng] as LatLng] : spots;
    base.fly(to.length ? to : HOME, { ...pad(), maxZoom: to.length > 1 ? 12.5 : 11 });
  };

  return {
    fit, mark, label: base.label, ready: base.ready,
    zoom: (by: 1 | -1) => { map.setZoom(map.getZoom() + by); },
    /** Frames the last stay search. */
    around: () => around(),
    focus: (s: Point) => base.fly([[s.lat, s.lng]], { ...pad(), maxZoom: Math.max(12, Math.min(13.5, map.getZoom())), duration: .8 }),
    destroy() { for (const t of timers) clearTimeout(t); base.destroy(); },

    /** Price tags around a point, nearest first. `all` frames every tag instead of the circle. */
    stays(at: Point, radius: number, list: PriceTag[], groups: DayGroup[], all: boolean) {
      const next = JSON.stringify(['stays', at.lat, at.lng, radius, list.map(h => [h.id, h.tag, h.saved]), groups.map(g => g.stops.length)]); if (next === drawn) return;
      const to = JSON.stringify([at.lat, at.lng, radius, all && list.length]), moved = to !== where; drawn = next; where = to; first = false;
      layer.clearLayers();
      for (const g of groups) {
        route(pinned(g), g.color, false, 0);
        for (const s of pinned(g)) L.marker([s.lat, s.lng], { interactive: false, keyboard: false, icon: pointIcon(html`<div class="spot dim" style="--c:${g.color};--i:0"></div>`) }).addTo(layer);
      }
      ring([at.lat, at.lng], radius, 'var(--brand)', { renderer: svg, weight: 1, fillOpacity: .035 }).addTo(layer);
      L.marker([at.lat, at.lng], { interactive: false, zIndexOffset: 500, icon: pointIcon('<div class="here"></div>') }).addTo(layer);
      homes = list.map((h, i) => ({ m: L.marker([h.lat, h.lng], { title: h.name, alt: h.name, zIndexOffset: 1500 - i, icon: pointIcon(html`<div class="tag" data-ids="${h.id}" style="--i:${i}">${new Raw(h.saved ? '<i></i>' : '')}<b>${h.tag}</b></div>`) }).on('click', () => onHome(h.id)).on('mouseover', () => onHover(h.id)).on('mouseout', () => onHover('')).addTo(layer) }));
      pins = [{ at: [at.lat, at.lng] }, ...list.map(h => ({ at: [h.lat, h.lng] as LatLng, wide: 34, top: 40 }))];
      // Frame the point and the places nearest to it, or the whole circle when there are few.
      const d = radius / 111, spots = list.map((h): LatLng => [h.lat, h.lng]);
      const box: LatLng[] = all && list.length ? spots : list.length > 2 ? [[at.lat, at.lng], ...spots.slice(0, 12)] : [[at.lat - d, at.lng - d], [at.lat + d, at.lng + d]];
      around = () => base.fly(box, { ...pad(), maxZoom: 14 }); tidy();
      if (moved) settled(() => around()); else base.label();
    },
    /** Places the group added. They show in every tab. */
    own(list: Spot[]) {
      const next = JSON.stringify(list); if (next === drawnOwn) return; drawnOwn = next;
      ours.clearLayers(); ownAt = list.map(s => [s.lat, s.lng]);
      list.forEach((s, i) => { doubt(s, 'var(--brand)', ours); L.marker([s.lat, s.lng], { title: s.name, alt: s.name, zIndexOffset: -300, icon: pointIcon(html`<div class="landmark ours" style="--i:${i}">${ownNiche}<b>${s.name}</b></div>`) }).on('click', () => onOwn(s)).addTo(ours); });
      settled(() => { base.label(); tidy(); });
    },
    /** The plan: one route per day, numbered pins for the open day and dots for the rest. */
    show(groups: DayGroup[], sel: string, home: MaybePoint) {
      homes = null; const next = JSON.stringify(['plan', groups]);
      if (next !== drawn) {
        const active = groups.filter(g => g.active), many = active.length > 1, to = JSON.stringify(active.flatMap(g => g.stops.map(s => [s.lat, s.lng]))), moved = to !== where;
        drawn = next; where = to; layer.clearLayers(); pins = [];
        const spots = active.flatMap(pinned).map((s): LatLng => [s.lat, s.lng]);
        if (moved && !first) fit(spots, home);
        const wait = !first && moved && !calm;
        let n = 0;
        for (const g of [...groups].sort((a, b) => +a.active - +b.active)) {
          const stops = g.stops.map((s, i) => ({ ...s, n: i + 1 })).filter(hasPin);
          if (g.active && wait && !many) { // after the flight, when path lengths are final
            const t = setTimeout(() => { timers.delete(t); if (drawn === next) route(stops, g.color, true, 0); }, 1150); timers.add(t);
          } else route(stops, g.color, g.active, 120 * n);
          const spot = new Map<string, typeof stops>();
          for (const s of stops) { const k = `${s.lat.toFixed(3)},${s.lng.toFixed(3)}`; spot.set(k, [...spot.get(k) ?? [], s]); }
          for (const list of spot.values()) {
            const s = list[0], ids = list.map(x => x.id); if (g.active) doubt(s, g.color, layer);
            const text = many ? '' : list.length > 2 ? `${s.n}+` : list.map(x => x.n).join(', '), shape = !g.active || many ? 'spot' : 'pin';
            L.marker([s.lat, s.lng], { title: list.map(x => x.title).join(', '), alt: s.title, zIndexOffset: g.active ? 1000 - n : 0, icon: pointIcon(html`<div class="${shape}" data-ids="${ids.join(' ')}" style="--c:${g.color};--i:${n}"><b>${text}</b></div>`) })
              // Several activities at one spot: each tap opens the next.
              .on('click', () => onPick(ids[(ids.indexOf(selected) + 1) % ids.length])).on('mouseover', () => onHover(s.id)).on('mouseout', () => onHover('')).addTo(layer);
            pins.push({ at: [s.lat, s.lng] }); if (g.active) n++;
          }
        }
        if (first) { first = false; settled(() => fit(spots, home)); }
        base.label();
      }
      selected = sel; mark(sel, 'on');
    },
    /** One place with its name, or the whole region. */
    visit(p: Place | null) {
      layer.clearLayers(); drawn = where = ''; homes = null; pins = p ? [{ at: [p.lat, p.lng], wide: 60, top: 60 }] : [];
      if (!p) return base.fly(HOME, pad());
      L.marker([p.lat, p.lng], { interactive: false, icon: pointIcon(html`<div class="beacon"><b>${p.name}</b></div>`) }).addTo(layer);
      base.fly([[p.lat - .22, p.lng - .22], [p.lat + .22, p.lng + .22]], { ...pad(), maxZoom: 10.5, duration: 1.9 });
    },
  };
}
