import * as X from './logic.js';
import { app, $, days, dayColor, person, cash, short, clock, today, stayQuery, lastPin, openNights, units, findHome, plural } from './state.js';
import { openStore, saveFile, COLLS } from './store.js';
import { tripMap } from './map.js';
import { SPOTS, TOUR } from './region.js';
import * as Y from './stays.js';
import { sampleTrip } from './sample.js';
import { icon } from './icons.js';
import { morph, flip, tally, forget, calm, EASE } from './motion.js';
import { startSheet, setSnap, getSnap, covered, wide } from './sheet.js';
import * as V from './views.js';
import * as F from './forms.js';

const { ui } = app, body = document.body, view = $('view');
const VIEWS = { plan: V.plan, stays: V.stays, calendar: V.calendar, budget: V.budget, group: V.group };
const TABS = [['plan', 'map', 'Plan'], ['calendar', 'calendar-days', 'Calendar'], ['stays', 'house', 'Stays'], ['budget', 'wallet', 'Budget'], ['group', 'users', 'Group']];
let drawn = false, map = null, dest = null, tourT = 0;

/* ---------- saving ---------- */
let toastT;
function toast(text, undo) {
  const t = $('toast'); t.innerHTML = `<span></span>${undo ? '<button>Undo</button>' : ''}`; t.firstChild.textContent = text;
  // Dialogs sit in the top layer, so the toast has to live inside an open one.
  t.hidden = false; ($('dlg').open && !$('dlg').classList.contains('bye') ? $('dlg') : body).append(t); clearTimeout(toastT);
  if (!calm) t.animate([{ opacity: 0, translate: '0 24px' }, { opacity: 1, translate: '0 0' }], { duration: 350, easing: EASE });
  if (undo) t.querySelector('button').onclick = () => { t.hidden = true; attempt(undo()); };
  toastT = setTimeout(() => { t.hidden = true; }, undo ? 8000 : 5000);
}
async function attempt(p) {
  try { await p; return true; } catch (e) { console.error(e); toast(app.store.mode === 'local' ? 'That did not save. This browser is out of space or blocks storage for this page.' : 'That did not save. If this is a shared trip, ask its owner for edit access, then try again.'); return false; }
}

/* ---------- drawing ---------- */
let lastView = '', lastTab = '';
function render() {
  const { S, store } = app; if (!S) return;
  const t = S.trip, ds = days(), mode = t ? 'trip' : 'empty';
  if (!VIEWS[ui.tab]) ui.tab = 'plan';
  if (t && ui.day !== 'all' && !ds.includes(ui.day)) ui.day = ds.includes(today()) ? today() : 'all';
  if (!S.stops.some(s => s.id === ui.sel && (ui.day === 'all' || s.date === ui.day))) ui.sel = '';
  const fresh = body.dataset.mode !== mode; body.dataset.mode = mode; body.dataset.tab = ui.tab;
  document.documentElement.style.setProperty('--accent', t && ui.tab === 'plan' && ui.day !== 'all' ? dayColor(ui.day) : 'var(--brand)');
  if (fresh) { forget(); lastView = ''; setSnap('half', true); }

  if (t) {
    stopTour();
    morph($('head'), V.headView());
    const key = ui.tab + (ui.tab === 'plan' ? ui.day : ui.tab === 'calendar' ? ui.cal : ''), order = ['all', ...ds], old = lastView.slice(4);
    const dir = lastTab === ui.tab && ui.tab === 'plan' && lastView ? Math.sign(order.indexOf(ui.day) - order.indexOf(old)) : 0;
    if (key !== lastView) view.scrollTop = 0;
    flip(view, () => morph(view, VIEWS[ui.tab]()), dir);
    if (key !== lastView) entered();
    lastView = key; lastTab = ui.tab;
  } else if (fresh) { $('head').innerHTML = ''; view.innerHTML = V.hero(TOUR); lastView = ''; startHero(); }
  if (!t && store?.mode === 'local' && window.claude && !$('offline')) view.firstElementChild.insertAdjacentHTML('beforeend', '<p id="offline" class="quiet">You are not signed in, so a trip you make here stays in this browser.</p>');
  tally(view, n => X.money(n).replace('₱', '')); navigate(t); draw(fresh);
}
function entered() {
  document.querySelector('.strip [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm || !lastView ? 'auto' : 'smooth' });
  const g = view.querySelector('.grid'); if (!g) return;
  const top = Math.min(...[...g.querySelectorAll('.col .ev')].map(e => e.offsetTop), 1e4); if (top < 1e4) g.scrollTop = Math.max(0, top - 20);
}
function navigate(t) {
  const n = $('nav'); if (!t) return;
  if (!n.firstChild) n.innerHTML = `<i class="glide"></i>${TABS.map(([k, i, l]) => `<button data-tab="${k}">${icon(i, 22)}<span>${l}</span></button>`).join('')}<button class="plus" data-act="plus">${icon('plus', 24)}<span></span></button>`;
  for (const b of n.querySelectorAll('[data-tab]')) b.dataset.tab === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  const does = { budget: 'Log expense', group: 'Add person', stays: 'Add place' }[ui.tab] || 'Add activity', plus = n.querySelector('.plus'); plus.setAttribute('aria-label', does); plus.lastElementChild.textContent = 'Add';
  const on = n.querySelector('[aria-current]'), g = n.querySelector('.glide');
  Object.assign(g.style, { width: `${on.offsetWidth}px`, transform: `translateX(${on.offsetLeft}px)` });
}
function draw(fresh) {
  if (!window.L) return;
  if (!map) {
    map = tripMap($('map'), { room: covered, onPick: pick, onSpot: p => { if (app.S.trip) F.openForm('spot', p); else choose(p); }, onHome: id => openHome(id), onHover: id => { for (const e of view.querySelectorAll('[data-hover]')) e.classList.toggle('hover', e.dataset.hover === id); } });
    map.ready.catch(() => toast('The map could not load. Reload the page to try again.'));
    $('controls').innerHTML = `<button class="round" data-act="zoomin" aria-label="Zoom in">${icon('plus')}</button><button class="round" data-act="zoomout" aria-label="Zoom out">${icon('minus')}</button><button class="round" data-act="place" aria-label="Add a location" title="Add a location">${icon('map-pin-plus')}</button><button class="round" data-act="fit" aria-label="Fit the route on the map">${icon('scan')}</button>`;
  }
  const { S } = app; map.own(S.trip ? S.spots : []); if (!S.trip) { if (fresh) map.visit(null); drawn = false; return; }
  const groups = active => days().map(d => ({ color: dayColor(d), active: active(d), stops: X.dayStops(S.stops, d).map(({ id, title, lat, lng, km }) => ({ id, title, lat, lng, km })) }));
  if (ui.tab === 'stays') { const r = V.stayResults(); map.stays(r.q, r.reach, r.list.map(b => ({ id: b.id, name: b.name, tag: b.tag, saved: r.saved.has(b.id), lat: b.lat, lng: b.lng })), groups(() => false), '', r.q.kind === 'saved'); drawn = true; return; }
  // Other tabs leave the map as it was; it is mostly covered there.
  if (ui.tab !== 'plan' && drawn) return; drawn = true;
  const all = ui.tab !== 'plan' || ui.day === 'all';
  map.show(groups(d => all || d === ui.day), all ? '' : ui.sel, S.trip);
}
const refit = () => { if (!map) return; const { S } = app; if (!S?.trip) return dest ? map.visit(dest) : map.visit(null); if (ui.tab === 'stays') { return map.around(); } map.fit((ui.day === 'all' ? S.stops : X.dayStops(S.stops, ui.day)).filter(X.hasPin).map(s => [s.lat, s.lng]), S.trip); };
function pick(id) {
  const s = app.S.stops.find(x => x.id === id); if (!s) return;
  ui.tab = 'plan'; ui.day = s.date; ui.sel = id; if (getSnap() === 'peek') setSnap('half', true); render();
  view.querySelector('.stop.open')?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
}
function goDay(d) { ui.tab = 'plan'; ui.day = d; ui.sel = ''; if (getSnap() === 'full') setSnap('half', true); render(); }

/* ---------- first screen ---------- */
function choose(p) {
  stopTour(); dest = p; map?.visit(p);
  for (const b of view.querySelectorAll('[data-tour]')) b.setAttribute('aria-pressed', TOUR[b.dataset.tour][0] === p.name);
  $('begin').textContent = `Plan a trip to ${p.name}`;
}
function startHero() {
  F.placeSearch($('find'), p => { const q = p.est ? { ...p, name: p.by, area: '' } : p; $('find').value = q.name; $('find').blur(); choose(q); });
  $('find').addEventListener('focus', stopTour);
  view.querySelector('.tour').onclick = e => { const b = e.target.closest('[data-tour]'); if (!b) return; const [name, area, lat, lng] = TOUR[b.dataset.tour]; $('find').value = ''; choose({ name, area, lat, lng }); };
  if (calm) return;
  // Until someone touches the page, drift between a few places.
  let i = -1;
  const step = () => { if (!map || $('dlg').open || document.hidden) return; i = (i + 1) % TOUR.length; const [name, area, lat, lng] = TOUR[i]; map.visit({ name, area, lat, lng }); view.querySelectorAll('[data-tour]').forEach((b, k) => b.classList.toggle('near', k === i)); };
  tourT = setInterval(step, 5200); addEventListener('pointerdown', stopTour, { once: true });
}
function stopTour() { clearInterval(tourT); tourT = 0; for (const b of view.querySelectorAll('.near')) b.classList.remove('near'); }

/* ---------- actions ---------- */
async function submit() {
  const { kind, item } = F.form, { store, S } = app, { fail } = F, v = id => $(id)?.value.trim() ?? '';
  const bad = [...$('dlg').querySelectorAll('input,select')].find(e => !e.checkValidity());
  if (bad) return fail(bad.id === 'e-amount' ? 'Enter how much was paid.' : bad.validity.valueMissing || bad.validity.badInput ? `Fill in "${bad.labels[0].firstElementChild.textContent}" to save.` : bad.validationMessage, bad.id);
  if (kind === 'confirm') { if (await attempt(item.run())) F.close(); return; }
  let p, done;
  if (kind === 'trip') {
    const start = v('t-start'), end = v('t-end') || start;
    if (!start) return fail('Pick your dates on the calendar.');
    if (X.daysBetween(start, end) > 89) return fail('Trips can be up to 90 days long.');
    const next = X.clean.trip({ name: v('t-name'), start, end, budget: v('t-budget'), place: v('t-place'), lat: v('t-lat'), lng: v('t-lng'), sample: S.trip?.sample });
    const shift = S.trip && $('t-shift')?.checked ? X.daysBetween(S.trip.start, next.start) : 0, stops = S.stops;
    const names = [...new Set([...v('t-people').split(','), v('t-one')].map(n => n.trim()).filter(Boolean))];
    p = (async () => {
      for (const n of names) await store.put('people', X.clean.people({ id: X.uid(), name: n }));
      if (shift) for (const s of stops) await store.put('stops', { ...s, date: X.addDays(s.date, shift) });
      await store.setTrip(next);
    })();
    if (!S.trip) ui.day = ''; else if (shift) ui.day = 'all';
  } else if (kind === 'stop') {
    if (v('s-end') && !v('s-start')) return fail('Add a start time too.', 's-start');
    if (v('s-end') && v('s-end') === v('s-start')) return fail('The start and end times are the same.', 's-end');
    const s = X.clean.stops({ id: item.id || X.uid(), title: v('s-title'), cat: F.picked('cat'), date: F.picked('date'), start: v('s-start'), end: v('s-end'), place: v('s-place'), lat: v('s-lat'), lng: v('s-lng'), km: v('s-km'), cost: v('s-cost'), booked: $('s-booked').checked, notes: v('s-notes') });
    if (!s) return fail('Pick a day.');
    p = store.put('stops', s); done = () => { if (ui.tab === 'plan') { ui.day = s.date; ui.sel = s.id; } };
  } else if (kind === 'expense') {
    const split = [...$('dlg').querySelectorAll('[name=split]:checked')].map(e => e.value);
    if (!split.length) return fail('Pick at least one person to split this between.');
    p = store.put('expenses', X.clean.expenses({ id: item.id || X.uid(), title: v('e-title'), amount: v('e-amount'), date: v('e-date'), payer: F.picked('payer'), cat: F.picked('cat'), split, stopId: v('e-stop'), partial: !!v('e-stop') && $('e-partial').checked }));
  } else if (kind === 'where') {
    if (v('w-lat') === '') return fail('Pick a place from the list, or tap the map.', 'w-place');
    const [name, ...rest] = v('w-place').split(/,\s*/); ui.stay = { ...ui.stay, name: name || 'Pinned spot', area: rest.join(', '), lat: +v('w-lat'), lng: +v('w-lng'), in: F.picked('in'), nights: +v('w-nights'), guests: +v('w-guests'), size: +F.picked('size'), radius: +F.picked('radius') };
    F.close(); go('stays'); view.scrollTop = 0; return;
  } else if (kind === 'found') {
    p = store.put('stays', X.clean.stays({ ...item, id: item.id || X.uid(), name: v('y-name'), url: v('y-url'), price: v('y-price'), place: v('y-place'), lat: v('y-lat'), lng: v('y-lng'), km: v('y-km'), kind: F.picked('kind') })); done = () => { stayQuery().kind = 'saved'; ui.tab = 'stays'; };
  } else if (kind === 'place') {
    if (v('l-lat') === '') return fail(v('l-place') ? 'Mention a landmark or barangay nearby, or tap the map.' : 'Say roughly where it is, or tap the map.', 'l-place');
    const s = X.clean.spots({ id: item.id || X.uid(), name: v('l-name'), place: v('l-place'), lat: v('l-lat'), lng: v('l-lng'), km: v('l-km'), url: v('l-src'), notes: v('l-notes') });
    p = store.put('spots', s); done = () => { if (getSnap() === 'full' && ui.tab === 'plan') setSnap('half', true); map?.focus(s); toast(`Added ${s.name} to the map`); };
  } else p = store.put('people', X.clean.people({ id: item.id || X.uid(), name: v('p-name') }));
  const btn = $('dlg').querySelector('.go'); btn.disabled = true; btn.classList.add('busy');
  if (await attempt(p)) { done?.(); F.close(); render(); } else { btn.disabled = false; btn.classList.remove('busy'); }
}
function newExpense(from = {}) {
  if (!app.S.people.length) { F.openForm('person'); toast('Add who is coming first, then log the expense.'); return; }
  F.openForm('expense', { payer: app.S.people[0].id, ...from });
}
const go = tab => { ui.tab = body.dataset.tab = tab; setSnap(tab === 'plan' || tab === 'stays' ? 'half' : 'full', true); render(); };
const newStop = (from = {}) => F.openForm('stop', { date: ui.day !== 'all' && days().includes(ui.day) ? ui.day : days()[0], ...from });
const ask = (title, text, yes, run) => F.openForm('confirm', { title, text, yes, run });
const reset = () => { ui.tab = 'plan'; ui.day = ui.sel = ''; ui.stay = dest = null; };
/* stays */
const openHome = id => { const b = findHome(id); if (b) F.openForm('home', b); };
function sleepOn(d) {
  const p = lastPin(d) || app.S.stops.find(X.hasPin), left = openNights().filter(x => x >= d).length || 1;
  ui.stay = { ...ui.stay, in: d, nights: Math.min(left, 2), kind: 'all', ...(p ? { name: p.place || p.title, area: '', lat: p.lat, lng: p.lng } : {}) }; go('stays');
}
async function heart(id, el) {
  const old = app.S.stays.find(s => (s.ref || s.id) === id), b = Y.BUILDINGS.find(x => x.id === id);
  if (!calm && !old) { el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 380, easing: EASE }); burst(el); }
  if (old) { if (await attempt(app.store.del('stays', old.id))) toast(`Removed ${old.name}`, () => app.store.put('stays', old)); }
  else if (await attempt(app.store.put('stays', X.clean.stays({ id: `b-${id}`, ref: id, name: b.name, place: b.area, lat: b.lat, lng: b.lng, kind: b.kind, votes: [] })))) toast(`Saved ${b.name} for the group`);
  if (F.form?.kind === 'home') { const on = app.S.stays.some(s => s.ref === id); el.setAttribute('aria-pressed', on); if (!el.classList.contains('heart')) el.textContent = on ? 'Saved' : 'Save'; }
}
/** A small shower of petals from an element. */
function burst(el) {
  if (calm) return; const r = el.getBoundingClientRect(), host = el.closest('dialog') || body;
  for (let i = 0; i < 10; i++) {
    const p = document.createElement('i'), a = i / 10 * 6.28, d = 34 + Math.random() * 26; p.className = 'petal'; p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:var(--d${i % 7 + 1})`; host.append(p);
    p.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 14}px) rotate(${a * 90}deg) scale(.3)`, opacity: 0 }], { duration: 650, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => p.remove();
  }
}
async function planStay() {
  const b = F.form.item, q = stayQuery(), r = Y.rate(b, q.size, b.lat == null ? q : b), n = b.own ? 1 : units(q), all = Y.middle(r) * q.nights * n;
  const s = X.clean.stops({ id: X.uid(), title: `Check in: ${b.name}`, cat: 'stay', date: q.in, start: '14:00', place: b.own ? b.area : `${b.name}, ${b.area}`, lat: b.lat, lng: b.lng, km: b.km, cost: all, notes: b.own && b.price ? `${plural(q.nights, 'night')} at ${cash(b.price)} a night.${b.url ? ` ${b.url}` : ''}` : `Estimate for ${plural(q.nights, 'night')}: ${cash(r.lo * q.nights * n)} to ${cash(r.hi * q.nights * n)}. ${b.own ? `Ask for the real price.${b.url ? ` ${b.url}` : ''}` : 'Check the live price before booking.'}` });
  if (await attempt(app.store.put('stops', s))) { F.close(); if (getSnap() === 'full') setSnap('half', true); ui.tab = 'plan'; ui.day = days().includes(s.date) ? s.date : 'all'; ui.sel = s.id; render(); toast(`Added ${b.name} to ${short(s.date)}`, () => app.store.del('stops', s.id)); }
}
const wipe = async () => { await app.store.replaceAll({ trip: null }); reset(); };
const slug = () => app.S.trip.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'trip';
const download = (n, t, m) => saveFile(n, t, m).catch(e => { if (e?.message === 'unavailable') F.fail('Downloads are not available here. Open the page on claude.ai and sign in.'); else console.warn(e); });

const ACT = {
  settings: () => F.openForm('settings'), close: F.close, addname: F.addName,
  newtrip: () => F.openForm('trip', dest ? { name: `${dest.name} trip`, place: dest.area ? `${dest.name}, ${dest.area}` : dest.name, lat: dest.lat, lng: dest.lng } : {}), edittrip: () => F.openForm('trip', app.S.trip),
  sample() { const d = new Date(); d.setDate(d.getDate() + 30 + (10 - d.getDay()) % 7); reset(); return attempt(app.store.replaceAll(sampleTrip(X.iso(d)))); },
  fresh: () => ask('Clear the sample trip?', 'The sample activities, people and expenses are removed for everyone, so you can start your own.', 'Clear sample', wipe),
  clear: () => ask('Delete this trip?', 'All activities, people and expenses are removed for everyone. This cannot be undone, so download a backup first if you may need it.', 'Delete trip', wipe),
  plus: () => ({ budget: newExpense, group: () => F.openForm('person'), stays: () => F.openForm('found') }[ui.tab] || newStop)(),
  where: () => F.openForm('where', stayQuery()), found: () => F.openForm('found'), editfound: () => F.openForm('found', app.S.stays.find(s => s.id === F.form.item.id)), planstay: planStay,
  wider() { const { next } = V.stayResults(), q = stayQuery(); if (next.km > 25) Object.assign(q, { name: next.area || next.name, area: '', lat: next.lat, lng: next.lng, radius: 5 }); else q.radius = [10, 25].find(r => r >= next.km); q.kind = 'all'; render(); },
  place: () => F.openForm('place'), editspot: () => F.openForm('place', app.S.spots.find(s => s.id === F.form.item.id)),
  spotplan: () => { const p = F.form.item; newStop({ title: p.name, cat: X.guessCat(p.name) || 'sight', place: [p.name, p.area].filter(Boolean).join(', ').slice(0, 160), lat: p.lat, lng: p.lng, km: p.km }); },
  spotstay: () => { const p = F.form.item; ui.stay = { ...stayQuery(), name: p.name, area: p.area, lat: p.lat, lng: p.lng, kind: 'all' }; F.close(); go('stays'); },
  add: () => newStop(), expense: () => newExpense(), person: () => F.openForm('person'),
  zoomin: () => map.map.zoomIn(1), zoomout: () => map.map.zoomOut(1), fit: refit,
  ics: () => download(`${slug()}.ics`, X.toICS(app.S.trip, app.S.stops), 'text/calendar'),
  backup: () => download(`${slug()}.json`, JSON.stringify({ app: 'group-trip-planner', version: 1, ...app.S }, null, 2), 'application/json'),
  restore: () => $('file').click(),
  async delete() {
    const { kind, item } = F.form, coll = { stop: 'stops', expense: 'expenses', person: 'people', found: 'stays', place: 'spots' }[kind];
    if (kind === 'person' && app.S.expenses.some(e => e.payer === item.id || e.split.includes(item.id))) return F.fail(`${item.name} is part of logged expenses. Change those first.`);
    if (await attempt(app.store.del(coll, item.id))) { F.close(); toast(`Deleted ${item.title || item.name}`, () => app.store.put(coll, item)); }
  },
};

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-col]'); if (!b || !app.S) return;
  const d = b.dataset, stop = id => app.S.stops.find(s => s.id === id);
  if (d.act) ACT[d.act]?.();
  else if (d.tab) { const same = ui.tab === d.tab; go(d.tab); if (same && d.tab === 'plan') { ui.day = 'all'; ui.sel = ''; } render(); }
  else if (d.day) goDay(d.day);
  else if (d.spot) { const s = app.S.spots.find(x => x.id === d.spot); if (s) { map?.focus(s); F.openForm('spot', { ...s, area: s.place, own: true }); } }
  else if (d.sleep) sleepOn(d.sleep);
  else if (d.near) { const p = lastPin(d.near), q = stayQuery(); Object.assign(q, { in: d.near, name: p.place || p.title, area: '', lat: p.lat, lng: p.lng }); q.nights = Math.max(1, Math.min(q.nights, X.daysBetween(d.near, app.S.trip.end))); render(); }
  else if (d.kind) { stayQuery().kind = d.kind; render(); }
  else if (d.home) openHome(d.home);
  else if (d.heart) heart(d.heart, b);
  else if (d.vote) { const [id, who] = d.vote.split(','), s = app.S.stays.find(x => x.id === id), on = s.votes.includes(who); if (!on) burst(b); attempt(app.store.put('stays', { ...s, votes: on ? s.votes.filter(v => v !== who) : [...s.votes, who] })); }
  else if (d.fill) F.fillPlace(stop(d.fill));
  else if (d.step) { const [id, n] = d.step.split(','), e = $(id); e.value = Math.max(+e.min, Math.min(+e.max, (+e.value || 0) + +n)); e.dispatchEvent(new Event('input', { bubbles: true })); }
  else if (d.cal) { ui.cal = d.cal; render(); }
  else if (d.sel) { ui.sel = ui.sel === d.sel ? '' : d.sel; const s = stop(ui.sel); render(); if (s && X.hasPin(s)) map?.focus(s); }
  else if (d.pick) pick(d.pick);
  else if (d.stop) F.openForm('stop', stop(d.stop));
  else if (d.book) { const s = stop(d.book); attempt(app.store.put('stops', { ...s, booked: !s.booked })); if (!s.booked) burst(b); }
  else if (d.pay) { const s = stop(d.pay); newExpense({ title: s.title, amount: X.toPay(s, app.S.expenses), cat: s.cat, stopId: s.id }); }
  else if (d.start) { const [cat, start, end] = d.start.split(','); newStop({ cat, start, end, guess: true }); }
  else if (d.expense) F.openForm('expense', app.S.expenses.find(s => s.id === d.expense));
  else if (d.person) F.openForm('person', app.S.people.find(s => s.id === d.person));
  else if (d.settle) { const [from, to, amount] = d.settle.split(','), x = X.clean.expenses({ id: X.uid(), title: 'Paid back', amount, date: today(), payer: from, split: [to], cat: 'other', transfer: true }); attempt(app.store.put('expenses', x)).then(ok => ok && toast(`${person(from)} paid ${person(to)} ${cash(+amount)}`, () => app.store.del('expenses', x.id))); }
  else if (d.unsettle) attempt(app.store.del('expenses', d.unsettle));
  else if (d.drop) F.dropName(d.drop);
  else if (d.len) { const s = $('s-start'); if (!s.value) s.value = '09:00'; $('s-end').value = X.toClock(X.mins(s.value) + +d.len); }
  else if (d.col && e.target === b) { const m = V.hourRange()[0] * 60 + Math.max(0, Math.floor((e.clientY - b.getBoundingClientRect().top) / V.HOUR * 2)) * 30; newStop({ date: d.col, start: X.toClock(m), end: X.toClock(m + 60) }); }
});
view.addEventListener('pointerover', e => map?.mark(e.target.closest('[data-hover]')?.dataset.hover || '', 'hover'));
view.addEventListener('pointerleave', () => map?.mark('', 'hover'));
document.addEventListener('keydown', e => {
  if (!app.S?.trip || ui.tab !== 'plan' || $('dlg').open || e.target.closest('input,#map') || !/^Arrow(Left|Right)$/.test(e.key)) return;
  const o = ['all', ...days()], i = o.indexOf(ui.day) + (e.key === 'ArrowRight' ? 1 : -1); if (o[i]) { e.preventDefault(); goDay(o[i]); }
});
// Swipe the day's list sideways to change day.
let sw = null;
view.addEventListener('touchstart', e => { sw = ui.tab === 'plan' && app.S?.trip && e.touches.length === 1 && !e.target.closest('.todo') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
view.addEventListener('touchend', e => {
  if (!sw) return; const dx = e.changedTouches[0].clientX - sw[0], dy = e.changedTouches[0].clientY - sw[1]; sw = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) { const o = ['all', ...days()], d = o[o.indexOf(ui.day) + (dx < 0 ? 1 : -1)]; if (d) goDay(d); }
});

// Drag activities around the hourly calendar. Touch needs a short hold so the grid can still scroll.
let drag = null;
view.addEventListener('pointerdown', e => {
  const ev = e.target.closest('.col .ev'); if (!ev || e.button) return;
  const s = app.S.stops.find(x => x.id === ev.dataset.stop), col = ev.closest('.col');
  drag = { ev, s, col, to: col, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, start: X.mins(s.start), touch: e.pointerType === 'touch' };
  if (drag.touch) drag.t = setTimeout(lift, 280);
});
function lift() { if (!drag) return; drag.on = true; drag.ev.classList.add('lift'); try { drag.ev.setPointerCapture(drag.id); } catch { /* pointer already gone */ } navigator.vibrate?.(8); }
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) { if (Math.hypot(dx, dy) < 7) return; if (drag.touch) { clearTimeout(drag.t); drag = null; return; } lift(); }
  const over = [...view.querySelectorAll('.col')].find(c => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; }) || drag.to, q = V.HOUR / 4;
  const steps = Math.max(-Math.floor(drag.start / 15), Math.min(Math.floor((1425 - drag.start) / 15), Math.round(dy / q)));
  drag.to = over; drag.now = drag.start + steps * 15;
  drag.ev.style.transform = `translate(${over.getBoundingClientRect().left - drag.col.getBoundingClientRect().left}px,${steps * q}px) scale(1.03)`;
  drag.ev.style.setProperty('--c', dayColor(over.dataset.col)); drag.ev.querySelector('small').textContent = clock(X.toClock(drag.now));
});
const drop = e => {
  if (!drag || e.pointerId !== drag.id) return; clearTimeout(drag.t); const d = drag; drag = null; if (!d.on) return;
  addEventListener('click', x => { if (x.target.closest('.ev') === d.ev) { x.stopPropagation(); x.preventDefault(); } }, { capture: true, once: true });
  const date = d.to.dataset.col, start = X.toClock(d.now ?? d.start), settleBack = () => { d.ev.classList.remove('lift'); d.ev.style.transform = ''; };
  if (e.type === 'pointercancel' || date === d.s.date && start === d.s.start) { settleBack(); render(); return; }
  const next = { ...d.s, date, start, end: d.s.end ? X.toClock(X.mins(start) + X.span(d.s)[1] - X.span(d.s)[0]) : '' }, from = d.ev.getBoundingClientRect();
  attempt(app.store.put('stops', next)).then(ok => {
    settleBack(); render(); if (!ok) return;
    const el = view.querySelector(`[data-key="e-${CSS.escape(d.s.id)}"]`), r = el?.getBoundingClientRect();
    if (r && !calm) el.animate([{ transform: `translate(${from.left - r.left}px,${from.top - r.top}px) scale(1.03)` }, { transform: 'none' }], { duration: 260, easing: EASE });
    toast(`Moved to ${short(date)}, ${clock(start)}`, () => app.store.put('stops', d.s));
  });
};
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
view.addEventListener('touchmove', e => { if (drag?.on) e.preventDefault(); }, { passive: false });
view.addEventListener('contextmenu', e => { if (e.target.closest('.ev')) e.preventDefault(); });

$('dlg').addEventListener('submit', e => { e.preventDefault(); submit(); });
$('dlg').addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try {
    const d = JSON.parse(await e.target.files[0].text()), trip = X.clean.trip(d.trip); if (!trip) throw new Error('no trip');
    const next = { trip }; for (const c of COLLS) next[c] = (d[c] || []).map(X.clean[c]).filter(Boolean);
    ask(`Restore "${trip.name}"?`, `The current trip is replaced for everyone with ${next.stops.length} activities and ${next.expenses.length} expenses from the backup.`, 'Restore', async () => { await app.store.replaceAll(next); reset(); });
  } catch { F.fail('That file is not a trip backup. Choose a .json file downloaded from this planner.'); }
});

/* ---------- start ---------- */
// A new published version reloads the page; keep the view and any half-filled form.
async function start(saved) {
  const { draft, tab, day, cal, sel, stay } = saved || {};
  Object.assign(ui, { tab: tab || 'plan', day: day || '', cal: cal || 'hours', sel: sel || '', stay: stay || null });
  let first = true, early = null;
  startSheet(refit); addEventListener('resize', () => navigate(app.S?.trip)); wide.addEventListener('change', () => render());
  const status = t => { const p = $('head').querySelector('p'); if (!app.S && p) p.textContent = t; };
  const onChange = s => {
    if (!app.store) { early = s; return; }
    app.S = s; if (drag?.on) return; render();
    if (first) {
      first = false; document.fonts?.ready.then(() => navigate(app.S.trip));
      const c = { stop: 'stops', expense: 'expenses', person: 'people', found: 'stays', place: 'spots' }[draft?.kind];
      if (draft && (c || draft.kind === 'trip')) F.openForm(draft.kind, c ? s[c].find(x => x.id === draft.id) || {} : s.trip || {}, draft.values);
    }
  };
  app.store = await openStore(onChange, e => { console.error(e); if (app.S) toast('Lost the connection to the shared trip. Reload the page.'); else status('The trip could not load. Reload the page to try again.'); }, () => status('Still connecting. You can edit once the trip has loaded.'));
  if (early) onChange(early);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...ui, draft: F.form && ['trip', 'stop', 'expense', 'person', 'found', 'place'].includes(F.form.kind) ? { kind: F.form.kind, id: F.form.item.id, values: F.values() } : null }));
hot?.ready ? hot.ready(start) : start(hot?.data);
