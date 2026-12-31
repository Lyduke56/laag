// The panel. On phones it is a bottom sheet with three resting heights; on wider screens CSS docks it at the side.
import { $ } from './state.js';
import { calm } from './motion.js';
export const wide = matchMedia('(min-width:760px)');
const NAV = 68, el = $('sheet');
let snap = 'half', onRest = () => {}, dragged = 0;
const space = () => innerHeight - (document.body.dataset.mode === 'trip' ? NAV : 0);
const size = s => ({ full: space() - 12, half: Math.round(space() * (document.body.dataset.tab === 'stays' ? .64 : .56)), peek: 178 })[s];
export const getSnap = () => snap;
export function setSnap(s, quiet) {
  const changed = s !== snap; snap = s; el.dataset.snap = s;
  el.style.height = wide.matches ? '' : `${size(s)}px`;
  if (changed && !quiet) setTimeout(onRest, calm ? 0 : 60);
}
/** Room the panel takes from the map, as [left, bottom]. */
export function covered() {
  if (wide.matches) return [document.body.dataset.mode === 'trip' ? Math.min(innerWidth * .58, { plan: 460, stays: 620 }[document.body.dataset.tab] || innerWidth) : el.offsetWidth, 0];
  return [0, innerHeight - space() + size(snap === 'full' ? 'half' : snap)];
}
export function startSheet(rest) {
  onRest = rest;
  addEventListener('resize', () => setSnap(snap, true));
  wide.addEventListener('change', () => { setSnap(snap, true); onRest(); });
  let d = null;
  // Letting go after a drag also fires a click; ignore that one.
  addEventListener('click', e => { if (Date.now() - dragged < 60) { e.stopPropagation(); e.preventDefault(); } }, true);
  const down = e => { if (!wide.matches && !e.button) d = { id: e.pointerId, y: e.clientY, h: el.offsetHeight, t: e.timeStamp, last: e.clientY, v: 0, on: false }; };
  $('grab').addEventListener('pointerdown', down); $('head').addEventListener('pointerdown', down);
  addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y;
    if (!d.on) { if (Math.abs(dy) < 6) return; d.on = true; el.classList.add('drag'); }
    d.v = .7 * (e.clientY - d.last) / Math.max(1, e.timeStamp - d.t) + .3 * d.v; d.last = e.clientY; d.t = e.timeStamp;
    el.style.height = `${Math.max(120, Math.min(size('full'), d.h - dy))}px`;
  });
  const up = e => {
    if (!d || e.pointerId !== d.id) return;
    const was = d; d = null; if (!was.on) return;
    el.classList.remove('drag'); dragged = Date.now();
    const h = el.offsetHeight - was.v * 180, near = ['peek', 'half', 'full'].sort((a, b) => Math.abs(size(a) - h) - Math.abs(size(b) - h))[0];
    setSnap(near);
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  $('grab').addEventListener('click', () => setSnap({ peek: 'half', half: 'full', full: 'half' }[snap]));
  setSnap(snap, true);
}
