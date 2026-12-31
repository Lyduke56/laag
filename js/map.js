// Leaflet over a local boundary file, so the islands draw with no tile server.
// Outside claude.ai, OpenStreetMap streets fade in when you zoom close.
import { esc, hasPin, km } from './logic.js';
import { REGION, HOME, SPOTS } from './region.js';
import { loadData, loadFine, loadBarangays } from './geo.js';
import { sticker, plain, mine } from './art.js';
import { calm } from './motion.js';

const L = window.L, ONLINE = !window.claude;
// light-dark() tokens only resolve on an element, so read them through one.
const probe = document.createElement('i'); probe.hidden = true; document.body.append(probe);
const color = n => { probe.style.color = `var(${n})`; return getComputedStyle(probe).color; };
// Fine lines that follow the coast, as on an engraved chart: each is a wide stroke with a narrower one of sea on top.
let paint = {};
const readPaint = () => { paint = { land: color('--land'), coast: color('--coast'), far: color('--far'), sea: color('--sea'), lines: [[46, color('--water1')], [32, color('--water2')], [20, color('--water3')], [10, color('--water4')]] }; };
const Sea = L?.Canvas.extend({
  _fillStroke(ctx, layer) {
    if (!layer.options.isLand) return L.Canvas.prototype._fillStroke.call(this, ctx, layer);
    if (layer.options.isLand === 'far') { ctx.fillStyle = paint.far; ctx.fill('evenodd'); return; }
    const k = Math.min(1.25, Math.max(.3, (layer._map.getZoom() - 3) / 5));
    ctx.lineJoin = ctx.lineCap = 'round';
    // In flight only the nearest line is drawn, to keep it smooth.
    for (const [w, c] of layer._map._flying ? paint.lines.slice(-1) : paint.lines) { ctx.lineWidth = w * k + 1.8; ctx.strokeStyle = c; ctx.stroke(); ctx.lineWidth = w * k; ctx.strokeStyle = paint.sea; ctx.stroke(); }
    ctx.fillStyle = paint.land; ctx.fill('evenodd'); ctx.lineWidth = 1.1; ctx.strokeStyle = paint.coast; ctx.stroke();
  },
});

/** Sea, islands, stickers and names. `blocked()` returns pixel boxes that labels must avoid. */
export function baseMap(el, { blocked = () => [], labels = 24, onSpot } = {}) {
  readPaint();
  const map = L.map(el, { minZoom: 6.5, maxZoom: ONLINE ? 19 : 14, zoomSnap: .25, zoomControl: false, attributionControl: false, zoomAnimation: !calm, fadeAnimation: !calm });
  map.fitBounds(HOME, { animate: false });
  L.control.attribution({ prefix: false, position: 'topright' }).addTo(map).addAttribution((ONLINE ? '© OpenStreetMap, ' : '') + 'NAMRIA/PSA via OCHA, GeoNames');
  map.on('moveend', () => { map._flying = false; el.classList.remove('flying'); });
  const names = L.layerGroup().addTo(map), shown = new Map();
  let places = [], land, far, close, borders, lanes, grid, renderer, dead = false;
  if (ONLINE) L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { minZoom: 12, maxZoom: 19 }).addTo(map);
  // Landmark drawings: as many as fit, most famous first. They stay put between moves so they do not flicker.
  const stickers = used => {
    const z = map.getZoom(), px = z < 8.6 ? 34 : z < 10 ? 42 : 50, b = map.getBounds(), keep = new Set();
    el.style.setProperty('--stk', `${px}px`); el.classList.toggle('named', z >= 9.6); el.classList.toggle('distant', z < 8.3);
    for (const [n, area, lat, lng, k] of SPOTS) {
      if (!k || !b.contains([lat, lng])) continue;
      const c = map.latLngToContainerPoint([lat, lng]), h = px * .64, w = z >= 9.6 ? Math.max(h, n.length * 3.7) : px / 2 + 3, box = [c.x - w, c.y - h, c.x + w, c.y + h + (z >= 9.6 ? 16 : 0)];
      if (used.some(u => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) continue;
      used.push(box); keep.add(n);
      if (!shown.has(n)) shown.set(n, L.marker([lat, lng], { title: n, alt: n, zIndexOffset: -500, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="landmark" style="--i:${keep.size}">${sticker(k)}<b>${esc(n)}</b></div>` }) }).on('click', () => onSpot({ name: n, area, lat, lng, k })).addTo(map));
    }
    for (const [n, m] of shown) if (!keep.has(n)) { m.remove(); shown.delete(n); }
  };
  const label = () => {
    names.clearLayers();
    const z = map.getZoom(), b = map.getBounds(), size = map.getSize();
    const used = [...blocked(), [size.x - 250, 0, size.x, 26]];
    if (onSpot) stickers(used);
    if (ONLINE && z >= 12) return;
    let n = 0;
    for (const p of places) {
      if (n >= labels) break;
      if (p[4] === 2 && z < 11 || p[0].startsWith('Poblacion') || !b.contains([p[2], p[3]])) continue;
      const c = map.latLngToContainerPoint([p[2], p[3]]), w = p[0].length * 7 + 16, box = [c.x - w / 2, c.y - 5, c.x + w / 2, c.y + 22];
      if (box[0] < 4 || box[2] > size.x - 4 || used.some(u => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) continue;
      used.push(box); n++;
      L.marker([p[2], p[3]], { interactive: false, keyboard: false, zIndexOffset: -1000, icon: L.divIcon({ className: `town r${p[4]}`, iconSize: [w, 24], iconAnchor: [w / 2, 3], html: `<i></i>${esc(p[0])}` }) }).addTo(names);
    }
  };
  const put = (l, on) => { if (l && on !== map.hasLayer(l)) on ? l.addTo(map) : l.remove(); };
  const line = (d, w) => L.polyline(d, { renderer, interactive: false, weight: w, color: color('--border'), smoothFactor: 1.2 });
  const detail = () => {
    const z = map.getZoom(), up = z >= 8.8 && !map._flying, down = z >= 11 && !map._flying && !(ONLINE && z >= 12);
    if (up && !close) loadFine().then(d => {
      if (dead || close) return;
      close = L.polygon(d.land, { renderer, interactive: false, isLand: true, weight: 40, smoothFactor: .6 }); borders = line(d.borders, 1.4); detail();
    }).catch(() => { /* the light coastline stays */ });
    if (down && !lanes) loadBarangays().then(d => { if (dead || lanes) return; lanes = line(d.borders, .9); detail(); }).catch(() => { /* town lines stay */ });
    if (close) { put(close, up); put(land, !up); put(borders, up && !(ONLINE && z >= 12)); }
    put(lanes, down); far?.bringToFront(); if (up) borders?.bringToFront(); if (down) lanes?.bringToFront();
  };
  const ready = loadData().then(d => {
    if (dead) return;
    renderer = new Sea({ padding: .5 });
    far = L.polygon(d.rest, { renderer, interactive: false, isLand: 'far', weight: 1 }).addTo(map);
    land = L.polygon(d.region, { renderer, interactive: false, isLand: true, weight: 40, smoothFactor: .8 }).addTo(map);
    // The half-degree grid of a chart, under everything.
    const net = []; for (let v = 8; v <= 13; v += .5) net.push([[v, 121], [v, 127]]); for (let v = 121; v <= 127; v += .5) net.push([[8, v], [13, v]]);
    grid = L.polyline(net, { renderer, interactive: false, weight: 1, color: color('--net') }).addTo(map).bringToBack();
    places = d.places; detail(); label();
    map.on('moveend resize', label).on('moveend', detail);
    // Long flights would run off the drawn area, so redraw a few times on the way.
    let last = 0;
    map.on('move', () => { const now = performance.now(); if (map._flying && now - last > 140) { last = now; renderer._reset(); } });
  });
  // Dragged out to open sea: bring the islands back.
  map.on('dragend', () => { if (!map.getBounds().intersects([[REGION.south, REGION.west], [REGION.north, REGION.east]])) fly(HOME); });
  const theme = () => { readPaint(); far?.redraw(); land?.redraw(); close?.redraw(); for (const l of [borders, lanes]) l?.setStyle({ color: color('--border') }); grid?.setStyle({ color: color('--net') }); };
  const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener('change', theme);
  const ro = new ResizeObserver(() => map.invalidateSize({ pan: false })); ro.observe(el);
  const fly = (to, opts = {}) => {
    const b = L.latLngBounds(to), o = { maxZoom: 12, ...opts };
    if (calm || opts.still) return map.fitBounds(b, { ...o, animate: false });
    el.classList.add('flying'); map._flying = true; detail(); map.flyToBounds(b, { duration: 1.1, easeLinearity: .3, ...o });
  };
  return { map, ready, fly, label, destroy() { dead = true; mo.disconnect(); ro.disconnect(); mq.removeEventListener('change', theme); map.remove(); } };
}

/** A gently bowed line through stops, drawn as true curves. It shows order, not the road taken. */
const Bow = L?.Polyline.extend({
  _updatePath() {
    const p = this.getLatLngs().map(q => this._map.project(q).subtract(this._map.getPixelOrigin())), f = n => n.toFixed(1); let d = '';
    for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], x = (a.x + b.x) / 2 + (b.y - a.y) * .16, y = (a.y + b.y) / 2 - (b.x - a.x) * .16; d += `${d ? '' : `M${f(a.x)} ${f(a.y)}`}Q${f(x)} ${f(y)} ${f(b.x)} ${f(b.y)}`; }
    this._renderer._setPath(this, d || 'M0 0');
  },
});

export function tripMap(el, { onPick, onHover, onSpot, onHome, room }) {
  let pins = [], sig = '', first = true, homes = null, hsig = '';
  const pad = () => { const [left, bottom] = room(); return { paddingTopLeft: [left + 48, 60], paddingBottomRight: [56, bottom + 40] }; };
  const base = baseMap(el, {
    onSpot,
    // Town names keep clear of the pins and of whatever the panel covers.
    blocked: () => {
      const [left, bottom] = room(), { x, y } = base.map.getSize(), out = pins.map(p => { const c = base.map.latLngToContainerPoint(p.at), w = p.wide || 20; return [c.x - w, c.y - (p.top || 52), c.x + w, c.y + (p.wide ? 26 : 4)]; });
      for (const p of ownAt) { const c = base.map.latLngToContainerPoint(p); out.push([c.x - 18, c.y - 40, c.x + 18, c.y + 24]); }
      if (left) out.push([0, 0, left, y]); if (bottom) out.push([0, y - bottom, x, y]); return out;
    },
  });
  let ownSig = '', ownAt = [];
  const { map } = base, layer = L.layerGroup().addTo(map), ours = L.layerGroup().addTo(map), svg = L.svg({ padding: .5 }).addTo(map);

  function route(stops, c, active, delay) {
    const at = stops.filter((s, i) => !i || km(stops[i - 1], s) > .05); if (at.length < 2) return;
    const add = o => new Bow(at.map(s => [s.lat, s.lng]), { renderer: svg, interactive: false, noClip: true, ...o }).addTo(layer);
    if (!active) { add({ color: c, weight: 1.5, opacity: .4 }); return; }
    const under = add({ color: 'var(--casing)', weight: 6, opacity: .85 }), main = add({ color: c, weight: 2.25 });
    if (calm) return;
    for (const l of [under, main]) {
      const p = l.getElement(), n = p.getTotalLength?.() || 0; if (!n) continue;
      p.animate([{ strokeDasharray: `${n}`, strokeDashoffset: n }, { strokeDasharray: `${n}`, strokeDashoffset: 0 }], { duration: 1100, delay, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'backwards' });
    }
  }
  // The seas by name, and a few little boats. The boats only bob; they are not ferries.
  for (const [n, a, o, turn] of [['Tañon Strait', 10.12, 123.26, -62], ['Bohol Sea', 9.43, 124.3, 0], ['Camotes Sea', 10.47, 124.33, -58], ['Visayan Sea', 11.36, 123.42, 0], ['Cebu Strait', 9.86, 123.72, -52]]) L.marker([a, o], { interactive: false, keyboard: false, zIndexOffset: -950, icon: L.divIcon({ className: 'seaname', iconSize: [0, 0], html: `<span style="--t:${turn}deg">${n}</span>` }) }).addTo(map);
  for (const [i, [a, o]] of [[10.1, 123.94], [10.62, 124.17], [9.4, 123.98], [10.88, 123.6]].entries()) L.marker([a, o], { interactive: false, keyboard: false, zIndexOffset: -900, icon: L.divIcon({ className: 'sail', iconSize: [0, 0], html: `<div style="--i:${i}">${plain('boat', 24)}</div>` }) }).addTo(map);
  const dots = (g, active) => { for (const s of g.stops.filter(hasPin)) L.marker([s.lat, s.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="spot${active ? '' : ' dim'}" style="--c:${g.color};--i:0"></div>` }) }).addTo(layer); };
  // Price tags that would overlap shrink to dots; the nearest places keep their price.
  const tidy = () => {
    // Names of the group's places give way to each other the same way.
    const names = []; ours.eachLayer(m => { const e = m.getElement?.()?.querySelector?.('.ours b'); if (!e) return; const c = map.latLngToContainerPoint(m.getLatLng()), w = e.textContent.length * 4 + 6, hit = names.some(([x, y, v]) => Math.abs(x - c.x) < v + w && Math.abs(y - c.y) < 24); e.hidden = hit; if (!hit) names.push([c.x, c.y, w]); });
    if (!homes) return; const used = [];
    for (const { m, sel } of homes) {
      const c = map.latLngToContainerPoint(m.getLatLng()), box = [c.x - 28, c.y - 33, c.x + 28, c.y - 2], hit = !sel && used.some(u => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1]);
      m.getElement()?.firstChild.classList.toggle('mini', hit); if (!hit) used.push(box);
    }
  };
  map.on('moveend', tidy);
  // How far off an estimated pin may be.
  const doubt = (s, c, to) => s.km > .15 && L.circle([s.lat, s.lng], { renderer: svg, radius: s.km * 1000, interactive: false, className: 'ringed', color: c, weight: 1.25, fillColor: c, fillOpacity: .06 }).addTo(to);
  const api = {
    ...base,
    /** Price tags around a point. `list`: [{ id, tag, saved, lat, lng }], nearest first. */
    stays(at, radius, list, groups, sel, all) {
      const next = JSON.stringify([at.lat, at.lng, radius, sel, list.map(h => [h.id, h.tag, h.saved]), groups.map(g => g.stops.length)]); if (next === hsig) return;
      const where = JSON.stringify([at.lat, at.lng, radius, all && list.length]), moved = where !== api.where; hsig = next; sig = ''; api.where = where; first = false;
      layer.clearLayers();
      for (const g of groups) { route(g.stops.filter(hasPin), g.color, false, 0); dots(g, false); }
      L.circle([at.lat, at.lng], { renderer: svg, radius: radius * 1000, interactive: false, className: 'ringed', color: 'var(--brand)', weight: 1, fillColor: 'var(--brand)', fillOpacity: .035 }).addTo(layer);
      L.marker([at.lat, at.lng], { interactive: false, zIndexOffset: 500, icon: L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="here"></div>' }) }).addTo(layer);
      homes = list.map((h, i) => ({ sel: h.id === sel, m: L.marker([h.lat, h.lng], { title: h.name, alt: h.name, zIndexOffset: 1500 - i, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="tag ${h.id === sel ? 'on' : ''}" data-ids="${esc(h.id)}" style="--i:${i}">${h.saved ? '<i></i>' : ''}<b>${esc(h.tag)}</b></div>` }) }).on('click', () => onHome(h.id)).on('mouseover', () => onHover(h.id)).on('mouseout', () => onHover('')).addTo(layer) }));
      pins = [{ at: [at.lat, at.lng] }, ...list.map(h => ({ at: [h.lat, h.lng], wide: 34, top: 40 }))];
      // Frame the point and the places nearest to it, or the whole circle when there are few.
      const d = radius / 111, box = all && list.length ? list.map(h => [h.lat, h.lng]) : list.length > 2 ? [[at.lat, at.lng], ...list.slice(0, 12).map(h => [h.lat, h.lng])] : [[at.lat - d, at.lng - d], [at.lat + d, at.lng + d]];
      api.around = () => base.fly(box, { ...pad(), maxZoom: 14 }); tidy();
      if (moved) base.ready.finally(api.around); else base.label();
    },
    around() {},
    /** Places the group added. They show in every tab. */
    own(list) {
      const next = JSON.stringify(list.map(s => [s.id, s.name, s.lat, s.lng, s.km])); if (next === ownSig) return; ownSig = next;
      ours.clearLayers(); ownAt = list.map(s => [s.lat, s.lng]);
      list.forEach((s, i) => { doubt(s, 'var(--brand)', ours); L.marker([s.lat, s.lng], { title: s.name, alt: s.name, zIndexOffset: -300, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="landmark ours" style="--i:${i}">${mine(30)}<b>${esc(s.name)}</b></div>` }) }).on('click', () => onSpot({ ...s, area: s.place, own: true })).addTo(ours); });
      base.ready.finally(() => { base.label(); tidy(); });
    },
    /** groups: [{ color, active, stops }]. Redraws only when something visible changed. */
    show(groups, sel, home) {
      homes = null; hsig = '';
      const next = JSON.stringify(groups.map(g => [g.color, g.active, g.stops.map(s => [s.id, s.lat, s.lng, s.km])]));
      if (next !== sig) {
        const where = JSON.stringify(groups.filter(g => g.active).flatMap(g => g.stops.map(s => [s.lat, s.lng]))), moved = where !== api.where; api.where = where;
        sig = next; layer.clearLayers(); pins = [];
        const spots = groups.filter(g => g.active).flatMap(g => g.stops.filter(hasPin)).map(s => [s.lat, s.lng]);
        if (moved && !first) api.fit(spots, home);
        const wait = first || !moved || calm ? 0 : 500;
        let n = 0;
        for (const g of [...groups].sort((a, b) => a.active - b.active)) {
          const stops = g.stops.map((s, i) => ({ ...s, n: i + 1 })).filter(hasPin), many = groups.filter(x => x.active).length > 1;
          // Draw after the flight, when path lengths are final.
          const mine = sig; g.active && wait && !many ? setTimeout(() => sig === mine && route(stops, g.color, true, 0), wait + 650) : route(stops, g.color, g.active, 120 * n);
          const spot = new Map();
          stops.forEach(s => { const k = `${s.lat.toFixed(3)},${s.lng.toFixed(3)}`; spot.has(k) ? spot.get(k).push(s) : spot.set(k, [s]); });
          for (const list of spot.values()) {
            const s = list[0]; if (g.active) doubt(s, g.color, layer);
            const text = many ? '' : list.length > 2 ? `${s.n}+` : list.map(x => x.n).join(', '), small = !g.active || many;
            const m = L.marker([s.lat, s.lng], {
              title: list.map(x => x.title).join(', '), alt: s.title, zIndexOffset: g.active ? 1000 - n : 0,
              icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="${small ? 'spot' : 'pin'}" data-ids="${esc(list.map(x => x.id).join(' '))}" style="--c:${g.color};--i:${n}"><b>${text}</b></div>` }),
            }).addTo(layer);
            m.on('click', () => onPick(list.find(x => x.id === api.sel) ? list[(list.findIndex(x => x.id === api.sel) + 1) % list.length].id : s.id)).on('mouseover', () => onHover(s.id)).on('mouseout', () => onHover(''));
            pins.push({ at: [s.lat, s.lng] }); if (g.active) n++;
          }
        }
        if (first) { first = false; base.ready.finally(() => api.fit(spots, home)); }
        base.label();
      }
      api.sel = sel; api.mark(sel, 'on');
    },
    fit(spots, home) {
      if (!spots.length && home && hasPin(home)) spots = [[home.lat, home.lng]];
      base.fly(spots.length ? spots : HOME, { ...pad(), maxZoom: spots.length > 1 ? 12.5 : 11 });
    },
    focus: s => base.fly([[s.lat, s.lng]], { ...pad(), maxZoom: Math.max(12, Math.min(13.5, map.getZoom())), duration: .8 }),
    mark(id, cls) { for (const p of el.querySelectorAll('[data-ids]')) p.classList.toggle(cls, !!id && p.dataset.ids.split(' ').includes(id)); },
    visit(p) {
      layer.clearLayers(); sig = hsig = ''; homes = null; api.where = ''; pins = p ? [{ at: [p.lat, p.lng], wide: 60, top: 60 }] : [];
      if (!p) return base.fly(HOME, pad());
      L.marker([p.lat, p.lng], { interactive: false, icon: L.divIcon({ className: '', iconSize: [0, 0], html: `<div class="beacon"><b>${esc(p.name)}</b></div>` }) }).addTo(layer);
      base.fly([[p.lat - .22, p.lng - .22], [p.lat + .22, p.lng + .22]], { ...pad(), maxZoom: 10.5, duration: 1.9 });
    },
  };
  return api;
}
export const pinIcon = () => L.divIcon({ className: '', iconSize: [0, 0], html: '<div class="pin on" style="--c:var(--accent);--i:0"><b></b></div>' });
