// The big map: routes, numbered pins and the group's own places, on top of baseMap.
import L from 'leaflet';
import { landmarkArt, MINE } from '@/lib/art';
import type { LatLng } from '@/lib/geo';
import { calm } from '@/lib/motion';
import { hasPin, km } from '@/lib/places';
import { HOME } from '@/lib/region';
import type { Frame } from '@/lib/selectors';
import type { Place, Point, Spot, Stop } from '@/lib/types';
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
type Options = {
  /** Room the panel takes, as [left, bottom] in pixels. */
  room: () => [number, number];
  onPick: (stopId: string) => void;
  onSpot: (p: Place) => void;
  onOwn: (s: Spot) => void;
  onHover: (id: string) => void;
};
export type TripMapApi = ReturnType<typeof tripMap>;

const SEAS: [name: string, lat: number, lng: number, turn: number][] = [['Tañon Strait', 10.12, 123.26, -62], ['Bohol Sea', 9.43, 124.3, 0], ['Camotes Sea', 10.47, 124.33, -58], ['Visayan Sea', 11.36, 123.42, 0], ['Cebu Strait', 9.86, 123.72, -52]];
const BOATS: LatLng[] = [[10.1, 123.94], [10.62, 124.17], [9.4, 123.98], [10.88, 123.6]];
const ownNiche = new Raw(`<span class="niche own" aria-hidden="true"><svg viewBox="0 0 24 24">${MINE}</svg></span>`);
const boat = new Raw(`<svg class="plainart" width="24" height="24" viewBox="0 0 64 64" aria-hidden="true">${landmarkArt('boat')?.svg}</svg>`);

export function tripMap(el: HTMLElement, { room, onPick, onSpot, onOwn, onHover }: Options) {
  /** What names keep clear of. `wide` and `top` are pixels around the point. */
  let pins: { at: LatLng; wide?: number; top?: number }[] = [], ownAt: { at: LatLng; name: string }[] = [];
  // What is drawn now, so the map only redraws when something visible changed and only moves when places did.
  let drawn = '', drawnOwn = '', drawnSpots = '', where = '', first = true, selected = '';
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const pad = (): L.FitBoundsOptions => { const [left, bottom] = room(); return { paddingTopLeft: [left + 48, 60], paddingBottomRight: [56, bottom + 40] }; };
  const base = baseMap(el, {
    onSpot,
    blocked: () => {
      const [left, bottom] = room(), { x, y } = map.getSize(), at = (p: LatLng) => map.latLngToContainerPoint(p);
      const out = pins.map((p): Box => { const c = at(p.at), w = p.wide || 20; return [c.x - w, c.y - (p.top || 52), c.x + w, c.y + (p.wide ? 26 : 4)]; });
      for (const p of ownAt) { const c = at(p.at), w = map.getZoom() >= 9.6 ? Math.max(18, p.name.length * 4) : 18; out.push([c.x - 18, c.y - 40, c.x + 18, c.y], [c.x - w, c.y, c.x + w, c.y + 24]); }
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

  // Names of the group's places give way to each other.
  const tidy = () => {
    const used: Box[] = [];
    ours.eachLayer(m => {
      const e = m instanceof L.Marker ? m.getElement()?.querySelector<HTMLElement>('.ours b') : null; if (!e) return;
      const c = map.latLngToContainerPoint((m as L.Marker).getLatLng()), w = (e.textContent ?? '').length * 4, box: Box = [c.x - w, c.y + 2, c.x + w, c.y + 22], hit = used.some(u => overlaps(box, u));
      e.hidden = hit; if (!hit) used.push(box);
    });
  };
  map.on('moveend', tidy);

  const mark = (id: string, cls: 'on' | 'hover') => { for (const p of el.querySelectorAll<HTMLElement>('[data-ids]')) p.classList.toggle(cls, !!id && !!p.dataset.ids?.split(' ').includes(id)); };
  const fit = ({ at, zoom }: Frame) => base.fly(at.length ? at : HOME, { ...pad(), maxZoom: zoom });

  return {
    fit, mark, label: base.label, ready: base.ready,
    zoom: (by: 1 | -1) => { map.setZoom(map.getZoom() + by); },
    focus: (s: Point) => base.fly([[s.lat, s.lng]], { ...pad(), maxZoom: Math.max(12, Math.min(14, map.getZoom())), duration: .8 }),
    destroy() { for (const t of timers) clearTimeout(t); base.destroy(); },

    /** Places the group added, and where the trip goes when nothing else marks it. They show in every tab. */
    own(list: Spot[], home: Place | null) {
      const next = JSON.stringify([list, home]); if (next === drawnOwn) return; drawnOwn = next;
      const put = (s: Point & { name: string }, i: number, open: () => void) => L.marker([s.lat, s.lng], { title: s.name, alt: s.name, zIndexOffset: -300, icon: pointIcon(html`<div class="landmark ours" style="--i:${i}">${ownNiche}<b>${s.name}</b></div>`) }).on('click', open).addTo(ours);
      ours.clearLayers(); ownAt = [...list, ...home ? [home] : []].map(s => ({ at: [s.lat, s.lng], name: s.name }));
      if (home) put(home, 0, () => onSpot(home));
      list.forEach((s, i) => { doubt(s, 'var(--brand)', ours); put(s, i, () => onOwn(s)); });
      settled(() => { base.label(); tidy(); });
    },
    /** Whether landmarks are drawn, and the points that keep theirs when they are not. */
    landmarks(every: boolean, at: Point[] = []) { const next = JSON.stringify([every, at]); if (next === drawnSpots) return; drawnSpots = next; base.landmarks(every, at); settled(base.label); },
    /** The plan: one route per day, numbered pins for the open day and dots for the rest. Moves when the frame changes. */
    show(groups: DayGroup[], sel: string, frame: Frame) {
      const next = JSON.stringify(['plan', groups, frame]);
      if (next !== drawn) {
        const active = groups.filter(g => g.active), many = active.length > 1, to = JSON.stringify(frame), moved = to !== where;
        drawn = next; where = to; layer.clearLayers(); pins = [];
        if (moved && !first) fit(frame);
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
        if (first) { first = false; settled(() => fit(frame)); }
        base.label(); tidy();
      }
      selected = sel; mark(sel, 'on');
    },
    /** One place with its name, or the whole region. */
    visit(p: Place | null) {
      layer.clearLayers(); drawn = where = ''; pins = p ? [{ at: [p.lat, p.lng], wide: 60, top: 60 }] : [];
      if (!p) return base.fly(HOME, pad());
      L.marker([p.lat, p.lng], { interactive: false, icon: pointIcon(html`<div class="beacon"><b>${p.name}</b></div>`) }).addTo(layer);
      base.fly([[p.lat - .22, p.lng - .22], [p.lat + .22, p.lng + .22]], { ...pad(), maxZoom: 10.5, duration: 1.9 });
    },
  };
}
