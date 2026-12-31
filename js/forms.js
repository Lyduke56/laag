// Dialog forms: markup, live behaviour, and reading values back out. Saving happens in app.js.
import * as X from './logic.js';
import { app, $, days, dayColor, personColor, cash, fmt, short, plural, today, ICON, units, stayQuery, lastPin, town } from './state.js';
import { icon } from './icons.js';
import { monthGrid, monthName, out, placeText } from './views.js';
import { baseMap, pinIcon } from './map.js';
import { searchPlaces, inRegion, nameAt } from './geo.js';
import { estimate, lookUp, trouble, via } from './lookup.js';
import { sticker, home, mine } from './art.js';
import * as Y from './stays.js';
import { SPOTS } from './region.js';
import { calm } from './motion.js';
const { esc, CATS } = X, dlg = $('dlg');
export let form = null;
let mini = null;

const inp = (id, label, v, a = '') => `<label class="f" for="${id}"><span>${label}</span><input id="${id}" value="${esc(v ?? '')}" ${a}></label>`;
const peso = (id, label, v, a = '') => `<label class="f" for="${id}"><span>${label}</span><span class="peso"><i>₱</i><input id="${id}" value="${esc(v || '')}" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0" ${a}></span></label>`;
const toggle = (id, label, v, a = '') => `<label class="switch"><span>${label}</span><input type="checkbox" role="switch" id="${id}" ${v ? 'checked' : ''} ${a}></label>`;
const pickCat = v => `<fieldset class="f"><legend>Type</legend><div class="chips">${Object.entries(CATS).map(([k, n]) => `<label class="chip"><input type="radio" name="cat" id="c-${k}" value="${k}" ${k === v ? 'checked' : ''}><span>${icon(ICON[k], 17)}${n}</span></label>`).join('')}</div></fieldset>`;
const step = (id, label, v, min, max) => `<div class="step"><label for="${id}">${label}</label><button type="button" class="round" data-step="${id},-1" aria-label="Fewer">${icon('minus', 18)}</button><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${v}"><button type="button" class="round" data-step="${id},1" aria-label="More">${icon('plus', 18)}</button></div>`;
const radios = (name, legend, list, v) => `<fieldset class="f"><legend>${legend}</legend><div class="chips">${list.map(([k, n]) => `<label class="chip"><input type="radio" name="${name}" id="${name}-${k}" value="${k}" ${String(k) === String(v) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>`;
const pinned = (p, s, label, ph) => `<div class="f where"><label for="${p}-place">${label}</label><div class="find">${icon('search')}<input id="${p}-place" value="${esc(s.place || '')}" maxlength="1000" autocomplete="off" placeholder="${ph}"><div id="found"></div></div></div>
    <div class="mini"><div id="minimap"></div><p id="placehint"></p></div><input type="hidden" id="${p}-lat" value="${s.lat ?? ''}"><input type="hidden" id="${p}-lng" value="${s.lng ?? ''}"><input type="hidden" id="${p}-km" value="${s.km || 0}"><input type="hidden" id="${p}-src" value="${esc(s.src || '')}">`;
const foot = (save, del) => `<p class="err" id="err" role="alert" hidden></p><footer>${del ? `<button type="button" class="round danger" data-act="delete" aria-label="${del}">${icon('trash-2')}</button>` : ''}<button class="go">${save}</button></footer>`;
const top = t => `<div class="dtop"><h2 id="dlgtitle">${t}</h2><button type="button" class="round" data-act="close" aria-label="Close">${icon('x')}</button></div>`;

const MARKUP = {
  trip: t => `${top(app.S.trip ? 'Trip details' : 'New trip')}${inp('t-name', 'Trip name', t.name, 'maxlength="80" required placeholder="Summer trip"')}
    <input type="hidden" id="t-start" value="${esc(t.start || '')}"><input type="hidden" id="t-end" value="${esc(t.end || '')}"><input type="hidden" id="t-place" value="${esc(t.place || '')}"><input type="hidden" id="t-lat" value="${t.lat ?? ''}"><input type="hidden" id="t-lng" value="${t.lng ?? ''}">
    <div class="f"><span id="rangelabel">Dates</span><div id="range" role="group" aria-labelledby="rangelabel"></div></div>
    ${app.S.stops.length ? toggle('t-shift', 'If the first day changes, move all activities with it', true) : ''}
    ${peso('t-budget', 'Group budget', t.budget)}
    ${app.S.people.length ? '' : `<div class="f"><label for="t-one">Who is coming?</label><div class="names" id="names"></div><input type="hidden" id="t-people" value=""><div class="join"><input id="t-one" maxlength="40" placeholder="Name" autocomplete="off" enterkeyhint="done"><button type="button" data-act="addname">Add</button></div></div>`}${foot(app.S.trip ? 'Save trip' : 'Create trip')}`,
  stop: s => { const ds = days(); if (s.date && !ds.includes(s.date)) ds.unshift(s.date); return `${top(s.id ? 'Edit activity' : 'New activity')}${inp('s-title', 'What are you doing?', s.title, 'maxlength="120" required placeholder="Lunch by the river"')}${pickCat(s.cat || 'activity')}
    <fieldset class="f"><legend>Day</legend><div class="chips dates">${ds.map(d => `<label class="chip" style="--c:${dayColor(d)}"><input type="radio" name="date" id="sd-${d}" value="${d}" ${d === s.date ? 'checked' : ''}><span><small>${fmt(d, { weekday: 'short' })}</small><b>${short(d)}</b></span></label>`).join('')}</div></fieldset>
    <div class="pair">${inp('s-start', 'Starts', s.start, 'type="time"')}${inp('s-end', 'Ends', s.end, 'type="time"')}</div><div class="chips quick" role="group" aria-label="Set how long">${[30, 60, 120, 180].map(m => `<button type="button" data-len="${m}">${X.length(m)}</button>`).join('')}</div>
    ${pinned('s', s, 'Where', 'Search, or describe where it is')}
    ${peso('s-cost', 'Planned cost for the whole group', s.cost)}<p class="under" id="s-each"></p>${toggle('s-booked', 'Already booked', s.booked)}
    <label class="f" for="s-notes"><span>Notes</span><textarea id="s-notes" maxlength="2000" placeholder="Booking code, what to bring">${esc(s.notes || '')}</textarea></label>${foot(s.id ? 'Save changes' : 'Add activity', s.id && 'Delete activity')}`; },
  expense: e => `${top(e.id ? 'Edit expense' : 'New expense')}<label class="amount" for="e-amount"><span class="sr">Amount in pesos</span><i>₱</i><input id="e-amount" value="${esc(e.amount || '')}" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0" required></label>
    ${inp('e-title', 'What was it for?', e.title, 'maxlength="120" required placeholder="Ferry tickets"')}
    <fieldset class="f"><legend>Who paid</legend><div class="chips">${app.S.people.map(p => `<label class="chip who" style="--c:${personColor(p.id)}"><input type="radio" name="payer" id="e-by-${esc(p.id)}" value="${esc(p.id)}" ${p.id === e.payer ? 'checked' : ''}><span><i>${esc(X.initials(p.name))}</i>${esc(p.name)}</span></label>`).join('')}</div></fieldset>
    <fieldset class="f"><legend>Split between</legend><div class="chips">${app.S.people.map(p => `<label class="chip who" style="--c:${personColor(p.id)}"><input type="checkbox" name="split" id="e-split-${esc(p.id)}" value="${esc(p.id)}" ${!e.split || e.split.includes(p.id) ? 'checked' : ''}><span><i>${esc(X.initials(p.name))}</i>${esc(p.name)}</span></label>`).join('')}</div><p class="under" id="e-each"></p></fieldset>
    ${pickCat(e.cat || 'other')}${inp('e-date', 'Date paid', e.date || today(), 'type="date" required')}
    <label class="f" for="e-stop"><span>For a planned activity</span><select id="e-stop"><option value="">None</option>${[...app.S.stops].sort(X.byTime).map(s => `<option value="${esc(s.id)}" ${s.id === e.stopId ? 'selected' : ''}>${esc(s.title)}, ${short(s.date)}</option>`).join('')}</select></label>
    <div id="partwrap">${toggle('e-partial', 'This is only part of its cost', e.partial)}</div>${foot(e.id ? 'Save changes' : 'Log expense', e.id && 'Delete expense')}`,
  person: p => `${top(p.id ? 'Edit person' : 'Add person')}${inp('p-name', 'Name', p.name, 'maxlength="40" required autocomplete="off"')}${foot(p.id ? 'Save changes' : 'Add person', p.id && 'Remove person')}`,
  where: q => { const ds = days(), ins = ds.includes(q.in) ? ds : [q.in, ...ds], near = ds.map(d => [d, lastPin(d)]).filter(([, p]) => p); return `${top('Find a place to stay')}
    ${pinned('w', { place: placeText(q), lat: q.lat, lng: q.lng }, 'Near where?', 'Search, or describe where it is')}
    ${near.length ? `<div class="chips quick" role="group" aria-label="From your plan">${near.slice(0, 6).map(([d, p]) => `<button type="button" data-fill="${esc(p.id)}">${fmt(d, { weekday: 'short' })}, ${esc(town(p) || p.title)}</button>`).join('')}</div>` : ''}
    <fieldset class="f"><legend>Check in</legend><div class="chips dates">${ins.map(d => `<label class="chip" style="--c:${dayColor(d)}"><input type="radio" name="in" id="wd-${d}" value="${d}" ${d === q.in ? 'checked' : ''}><span><small>${fmt(d, { weekday: 'short' })}</small><b>${short(d)}</b></span></label>`).join('')}</div></fieldset>
    <div class="steps">${step('w-nights', 'Nights', q.nights, 1, 30)}${step('w-guests', 'Guests', q.guests, 1, 40)}</div>
    ${radios('size', 'Size', Y.SIZES.map((z, i) => [i, z[0]]), q.size)}${radios('radius', 'How far away', [[2, '2 km'], [5, '5 km'], [10, '10 km'], [25, '25 km']], q.radius)}${foot('Show places')}`; },
  found: s => `${top(s.id ? 'Edit place' : 'Add a place you found')}<p class="under">Saw something on Airbnb, Facebook or Booking.com? Add it so the group can compare and vote.</p>${inp('y-name', 'Name', s.name, 'maxlength="120" required placeholder="Beach studio near Alona"')}${inp('y-url', 'Link', s.url, 'type="url" maxlength="1000" placeholder="https://"')}${peso('y-price', 'Price for one night, if you know it', s.price)}<p class="under" id="y-usual"></p>
    ${radios('kind', 'Looks like', [['tower', 'City condo'], ['beach', 'By the sea'], ['house', 'Apartment or house']], s.kind || 'house')}${pinned('y', s, 'Where is it?', 'Behind the market, 5 min from Alona Beach')}${foot(s.id ? 'Save changes' : 'Save for the group', s.id && 'Delete place')}`,
  place: s => `${top(s.id ? 'Edit location' : 'Add a location')}${s.id ? '' : '<p class="under">For a place that is not on the map: a relative\'s house, a small resort, a carinderia. Say what you know and its position is estimated.</p>'}${inp('l-name', 'What is it called?', s.name, 'maxlength="120" required placeholder="Tita Baby\'s beach house"')}
    ${pinned('l', { ...s, src: s.url }, 'Where is it, roughly?', 'Near Alona Beach, Tawala, Panglao')}
    <label class="f" for="l-notes"><span>Notes</span><textarea id="l-notes" maxlength="1000" placeholder="Gate color, who to call">${esc(s.notes || '')}</textarea></label>${foot(s.id ? 'Save changes' : 'Save location', s.id && 'Delete location')}`,
  home: b => { const q = stayQuery(), n = b.own ? 1 : units(q), r = Y.rate(b, q.size, b.lat == null ? q : b), mid = Y.middle(r), all = mid * q.nights * n, area = Y.areaRate(b.lat == null ? q : b, q.size), at = b.lat == null ? q : b, live = Y.links(b.own ? placeText(q) : `${b.name}, ${b.area}`, q.in, out(q), q.guests), saved = app.S.stays.some(s => (s.ref || s.id) === b.id);
    const stop = lastPin(q.in), near = SPOTS.filter(p => !stop || X.km(stop, { lat: p[2], lng: p[3] }) > .3).map(p => [p, X.km(at, { lat: p[2], lng: p[3] })]).sort((x, y) => x[1] - y[1]).slice(0, 3);
    return `<div class="bigpic"><div class="arch">${home(b.id, b.kind)}</div><button type="button" class="round" data-act="close" aria-label="Close">${icon('x')}</button></div><div><h2 id="dlgtitle">${esc(b.name)}</h2><p class="under">${esc(b.area || '')}${b.perks ? `. ${esc(b.perks)}.` : ''}</p></div>
    <dl class="sum"><div><dt>${r.lo === r.hi ? esc(cash(r.lo)) : `${esc(cash(r.lo))} to ${esc(cash(r.hi))}`} a night${b.price ? '' : `, ${Y.SIZES[q.size][0].toLowerCase()}`}</dt><dd>${b.price ? 'Your price' : 'Estimate'}</dd></div><div><dt>${plural(q.nights, 'night')}${n > 1 ? `, ${n} units` : ''}, at about ${esc(cash(mid))}</dt><dd>${esc(cash(all))}</dd></div><div class="big"><dt>Each, for ${plural(q.guests, 'guest')}</dt><dd>${esc(cash(Math.round(all / q.guests)))}</dd></div></dl>
    <p class="under">${b.own && !b.price ? `No price was added, so this is what people usually pay around ${esc(area.name)}. ` : b.own ? '' : mid < area.lo ? `Lower than usual around ${esc(area.name)}. ` : mid > area.hi ? `Higher than usual around ${esc(area.name)}. ` : `In the usual range around ${esc(area.name)}. `}Cleaning and service fees can add to this.${b.km ? ` Its spot on the map is an estimate, within about ${X.dist(b.km)}.` : ''}</p>
    <ul class="nearby">${stop && X.hasPin(stop) ? `<li>${icon('map-pin', 18)}<span>${esc(stop.title)}, your last stop on ${short(q.in)}</span><b>${X.km(at, stop).toFixed(1)} km</b></li>` : ''}${near.map(([p, d]) => `<li>${p[4] ? sticker(p[4], 28) : icon('map-pin', 18)}<span>${esc(p[0])}</span><b>${d.toFixed(1)} km</b></li>`).join('')}</ul>
    <div class="live">${b.own && b.url ? `<a class="small" href="${esc(b.url)}" target="_blank" rel="noopener">Open the listing${icon('external-link', 16)}</a>` : ''}${b.own ? '' : `<a class="small" href="${esc(live.airbnb)}" target="_blank" rel="noopener">Airbnb${icon('external-link', 16)}</a><a class="small" href="${esc(live.booking)}" target="_blank" rel="noopener">Booking.com${icon('external-link', 16)}</a>`}<a class="small" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.own && b.lat != null ? `${b.lat},${b.lng}` : `${b.name}, ${b.area}`)}" target="_blank" rel="noopener">Google Maps${icon('external-link', 16)}</a></div>
    ${b.src ? `<p class="fine">Price seen on ${b.src.map(k => `<a href="${esc(Y.source(k)[1])}" target="_blank" rel="noopener">${Y.source(k)[0]}</a>`).join(' and ')} in ${Y.CHECKED}, then scaled to your unit size. The picture is a drawing, and the pin marks the street or barangay.</p>` : ''}
    <p class="err" id="err" role="alert" hidden></p><footer>${b.own ? `<button type="button" data-act="editfound">Edit</button>` : `<button type="button" data-heart="${esc(b.id)}" aria-pressed="${saved}">${saved ? 'Saved' : 'Save'}</button>`}<button type="button" class="go" data-act="planstay">Add to plan</button></footer>`; },
  spot: p => `${top(esc(p.name))}<div class="spotart">${p.own ? mine(168) : sticker(p.k, 168)}</div><p class="under center">${esc(p.area)}${p.own ? `${p.area ? '. ' : ''}${p.km ? `Estimated, within about ${X.dist(p.km)}` : 'Pinned by the group'}.` : ''}</p>${p.notes ? `<p class="middle">${esc(p.notes)}</p>` : ''}${p.own ? `<div class="live middle"><button type="button" class="small" data-act="editspot">${icon('pencil', 17)}Edit</button><a class="small" href="${esc(X.directionsUrl([p]))}" target="_blank" rel="noopener">${icon('navigation', 17)}Open in Maps</a>${p.url ? `<a class="small" href="${esc(p.url)}" target="_blank" rel="noopener">Source${icon('external-link', 16)}</a>` : ''}</div>` : ''}<footer><button type="button" data-act="spotstay">Stays nearby</button><button type="button" class="go" data-act="spotplan">Add to plan</button></footer>`,
  settings: () => `${top('Trip settings')}<div class="menu"><button type="button" data-act="edittrip">${icon('pencil')}Name, dates and budget</button><button type="button" data-act="ics">${icon('calendar-days')}Download for a calendar app</button><button type="button" data-act="backup">${icon('download')}Download a backup</button><button type="button" data-act="restore">${icon('upload')}Restore a backup</button><button type="button" class="danger" data-act="clear">${icon('trash-2')}Delete this trip</button></div><input type="file" id="file" accept=".json,application/json" hidden><p class="err" id="err" role="alert" hidden></p>`,
  confirm: c => `${top(esc(c.title))}<p>${esc(c.text)}</p><p class="err" id="err" hidden></p><footer><button type="button" data-act="close">Cancel</button><button class="go">${esc(c.yes)}</button></footer>`,
};

const START = {
  trip() {
    const draw = ym => {
      const a = $('t-start').value, b = $('t-end').value;
      $('range').innerHTML = `<div class="rtop"><button type="button" class="round" data-month="-1" aria-label="Previous month">${icon('chevron-left')}</button><strong>${monthName(ym)}</strong><button type="button" class="round" data-month="1" aria-label="Next month">${icon('chevron-right')}</button></div>
        ${monthGrid(ym, d => [`data-date="${d}" class="${a && d >= a && d <= (b || a) ? 'in' : ''} ${d === a ? 'a' : ''} ${d === (b || a) ? 'b' : ''} ${d === today() ? 'now' : ''}" aria-pressed="${!!a && d >= a && d <= (b || a)}"`])}
        <p class="under" aria-live="polite">${a && b ? `${short(a)} to ${short(b)}, ${plural(X.daysBetween(a, b) + 1, 'day')}` : a ? 'Now tap the last day' : 'Tap the first day'}</p>`;
      $('range').dataset.ym = ym;
    };
    draw(($('t-start').value || today()).slice(0, 7));
    $('range').onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const ym = $('range').dataset.ym;
      if (b.dataset.month) { const [y, m] = ym.split('-').map(Number); draw(X.iso(new Date(y, m - 1 + +b.dataset.month, 1)).slice(0, 7)); $('range').querySelector(`[data-month="${b.dataset.month}"]`).focus(); return; }
      const d = b.dataset.date, s = $('t-start'), t = $('t-end');
      if (!s.value || t.value || d < s.value) { s.value = d; t.value = ''; } else t.value = d;
      draw(ym); $('range').querySelector(`[data-date="${d}"]`).focus(); touched();
    };
    names();
    $('t-one')?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addName(); } });
  },
  stop() {
    let auto = !form.item.id && (!form.item.cat || form.item.guess);
    dlg.querySelectorAll('[name=cat]').forEach(r => r.addEventListener('click', () => { auto = false; }));
    $('s-title').addEventListener('input', e => { const c = auto && X.guessCat(e.target.value); if (c) $(`c-${c}`).checked = true; });
    const each = () => { const n = app.S.people.length, v = +$('s-cost').value; $('s-each').textContent = n && v ? `${cash(Math.round(v / n * 100) / 100)} each for ${plural(n, 'person', 'people')}` : ''; };
    $('s-cost').addEventListener('input', each); each(); startMini('s');
  },
  where() {
    let auto = true; dlg.querySelectorAll('[name=size]').forEach(e => e.addEventListener('click', () => { auto = false; }));
    $('w-guests').addEventListener('input', () => { const i = Y.sizeFor(+$('w-guests').value || 1); if (auto) $(`size-${i}`).checked = true; }); startMini('w');
  },
  found() {
    const usual = () => { const q = stayQuery(), at = $('y-lat').value === '' ? q : { lat: +$('y-lat').value, lng: +$('y-lng').value }, a = Y.areaRate(at, q.size); $('y-usual').textContent = $('y-price').value ? '' : `Left blank, it counts as ${cash(a.lo)} to ${cash(a.hi)}, the usual price for a ${Y.SIZES[q.size][0].toLowerCase()} around ${a.name}.`; };
    dlg.firstElementChild.addEventListener('input', usual); startMini('y'); usual();
  },
  place: () => startMini('l'),
  expense() {
    const each = () => { const n = dlg.querySelectorAll('[name=split]:checked').length, v = +$('e-amount').value; $('e-each').textContent = n && v ? `${cash(Math.round(v / n * 100) / 100)} each` : n ? '' : 'Pick at least one person'; $('partwrap').hidden = !$('e-stop').value; };
    dlg.firstElementChild.addEventListener('input', each); each();
  },
};
const touched = () => dlg.firstElementChild?.dispatchEvent(new Event('input', { bubbles: true }));
function names() {
  if (!$('names')) return; const list = $('t-people').value.split(',').filter(Boolean);
  $('names').innerHTML = list.map((n, i) => `<span class="tagname" style="--c:var(--d${i % 7 + 1})">${esc(n)}<button type="button" data-drop="${i}" aria-label="Remove ${esc(n)}">${icon('x', 15)}</button></span>`).join('');
}
export function addName() {
  const e = $('t-one'), v = e.value.replace(/,/g, ' ').trim(); e.focus(); if (!v) return;
  $('t-people').value = [...new Set([...$('t-people').value.split(',').filter(Boolean), v])].join(','); e.value = ''; names();
}
export function dropName(i) { $('t-people').value = $('t-people').value.split(',').filter((_, k) => k !== +i).join(','); names(); }

export function openForm(kind, item = {}, saved) {
  mini?.destroy(); mini = null; form = { kind, item };
  dlg.className = `f-${kind}`; dlg.innerHTML = `<form novalidate>${MARKUP[kind](item)}</form>`;
  for (const [id, v] of Object.entries(saved || {})) { const e = $(id); if (e) /checkbox|radio/.test(e.type) ? e.checked = v : e.value = v; }
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0; START[kind]?.();
  dlg.querySelector('.dates :checked')?.closest('label').scrollIntoView({ block: 'nearest', inline: 'center' });
  // On a phone, focusing a field would open the keyboard before the form can be read.
  if (matchMedia('(pointer:fine)').matches) dlg.querySelector('input:not([type=hidden]),.go')?.focus(); else $('dlgtitle').setAttribute('tabindex', '-1'), $('dlgtitle').focus();
}
export const values = () => Object.fromEntries([...dlg.querySelectorAll('input,select,textarea')].filter(e => e.id && e.type !== 'file').map(e => [e.id, /checkbox|radio/.test(e.type) ? e.checked : e.value]));
export const picked = name => dlg.querySelector(`[name=${name}]:checked`)?.value || '';
export const fail = (msg, id) => { $('err').textContent = msg; $('err').hidden = false; $(id)?.focus(); if (!calm) dlg.querySelector('footer')?.animate([0, -7, 6, -4, 2, 0].map(x => ({ transform: `translateX(${x}px)` })), 320); };
export function close() {
  if (!dlg.open) return; if (calm) return dlg.close();
  dlg.classList.add('bye'); setTimeout(() => dlg.close(), 200);
}
dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
dlg.addEventListener('close', () => { mini?.destroy(); mini = null; form = null; document.body.append($('toast')); dlg.className = ''; dlg.innerHTML = ''; });
dlg.addEventListener('click', e => { if (e.target === dlg && ['settings', 'confirm', 'home', 'spot'].includes(form?.kind)) close(); });

/**
 * Live place search under an input. onPick gets { name, area, lat, lng, km?, est? }: `km` is set when the spot is an
 * estimate, `est` when it came from the words alone. onGuess gets the best match while typing, before anyone picks.
 * `about()` returns { name, doing } to help an online lookup.
 */
export function placeSearch(input, onPick, { onText, onGuess, near, about = () => ({}) } = {}) {
  let turn = 0, stop = null, hits = [];
  const box = () => input.parentElement.querySelector('#found');
  const row = (h, i) => `<button type="button" data-i="${i}">${h.own ? mine(28) : h.k ? sticker(h.k, 28) : icon(h.km ? 'circle-dashed' : 'map-pin', h.km ? 22 : 18)}<span><strong>${esc(h.name)}</strong><small>${esc(h.note || h.area)}</small></span></button>`;
  const show = (list, tail = '') => { hits = list; if (!box()) return; box().innerHTML = list.map(row).join('') + tail;
    // Above the phone keyboard, so the answers can be seen while typing.
    if (box().firstChild && dlg.contains(input) && matchMedia('(pointer:coarse)').matches) input.closest('.f').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); };
  const offer = v => via.name && v.trim().length > 3 ? `<button type="button" data-look>${icon('globe', 20)}<span><strong>Look it up online</strong><small>${via.name === 'claude' ? `Claude ${via.web ? 'searches the web' : 'works it out'}. Leave out private details.` : 'Searches OpenStreetMap'}</small></span></button>` : '';
  input.addEventListener('input', async () => {
    const mineTurn = ++turn, v = input.value, now = () => mineTurn === turn && box(); stop?.abort(); stop = null;
    if (onText && await onText(v, now)) { if (now()) show([]); return; }
    const found = await searchPlaces(v, near, app.S?.spots).catch(() => []), guess = found.length || v.trim().length < 4 ? [] : await estimate(v, near).catch(() => []);
    if (!now()) return; onGuess?.(found[0], guess[0]);
    show(found.length ? found : guess.map(g => ({ ...g, est: true, name: g.why, area: '', note: `Estimated from your words, within about ${X.dist(g.km)}` })), (found.length || guess.length || v.trim().length < 3 ? '' : `<p>Nothing on the map matches that. Mention a landmark or barangay nearby and the spot is estimated${via.name ? ', or look it up' : ''}.</p>`) + offer(v));
  });
  const look = async () => {
    const mineTurn = ++turn, text = input.value.trim(), ctl = stop = new AbortController(), now = () => mineTurn === turn && box();
    show([], `<p class="looking"><i></i><span>Looking it up. This can take a minute.</span><button type="button" class="small" data-halt>Stop</button></p>`);
    try {
      const list = await lookUp({ ...about(), text, near, signal: ctl.signal }); if (!now()) return;
      const links = [...new Map(list.filter(h => h.url).map(h => [h.url, new URL(h.url).hostname.replace(/^www\./, '')])).entries()];
      show(list.map(h => ({ ...h, name: h.name || about().name || 'Likely spot', note: `${[h.area, `within about ${X.dist(h.km)}`].filter(Boolean).join(', ')}. ${h.moved ? 'The exact spot is unclear, so this is the middle of the barangay.' : h.why}` })), list.length ? links.length ? `<p class="from">From ${links.map(([u, n]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(', ')}</p>` : '' : '<p>Nothing certain came up. Add a landmark or barangay, or tap the map.</p>');
    } catch (e) { if (now()) show([], e?.code === 'cancelled' || e?.name === 'AbortError' ? '' : `<p>${trouble(e)}</p>`); }
  };
  input.parentElement.addEventListener('click', e => {
    const b = e.target.closest('#found button'); if (!b) return; e.stopPropagation();
    if ('look' in b.dataset) return look();
    if ('halt' in b.dataset) { turn++; stop?.abort(); return show([]); }
    const h = hits[b.dataset.i]; turn++; show([]); onPick(h);
  });
}

/** The small map under a place field. `p` is the form's id prefix. An estimated spot shows as a pin inside a dashed circle. */
function startMini(p) {
  const hint = t => { if ($('placehint')) $('placehint').textContent = t; }, la = $(`${p}-lat`), ln = $(`${p}-lng`), off = $(`${p}-km`), src = $(`${p}-src`), field = $(`${p}-place`);
  if (!window.L) return hint('The map could not load. You can still save the place name.');
  mini = baseMap($('minimap'), { labels: 12 }); const me = mini, { map } = mini; let pin = null, ring = null, typed = !!field.value && p !== 'w';
  // Until someone picks a spot or taps the map, the pin follows what they type.
  let follow = p === 'w' || la.value === '' || +off.value > 0 && !src.value, soon = 0;
  const set = async (lat, lng, { zoom, km = 0, url = '' } = {}) => {
    if (!await inRegion(lat, lng).catch(() => true)) { if (mini === me) hint('That spot is outside Cebu and Bohol.'); return false; }
    if (mini !== me) return false;
    lat = +lat.toFixed(5); lng = +lng.toFixed(5); la.value = lat; ln.value = lng; off.value = km = km > .06 ? +km.toFixed(2) : 0; src.value = url;
    pin?.remove(); ring?.remove(); ring = null; pin = L.marker([lat, lng], { icon: pinIcon() }).addTo(map);
    if (km) ring = L.circle([lat, lng], { renderer: rings, radius: km * 1000, interactive: false, className: 'ringed', color: 'var(--accent)', weight: 1.5, fillColor: 'var(--accent)', fillOpacity: .08 }).addTo(map);
    if (zoom) { const b = L.latLng(lat, lng).toBounds(km * 2300); km ? me.fly([b.getSouthWest(), b.getNorthEast()], { maxZoom: 13.5, duration: .9 }) : me.fly([[lat, lng]], { maxZoom: zoom, duration: .9 }); }
    hint(km ? `Within ${X.dist(km)}. Tap the map to correct it.` : 'Tap the map to fine-tune the pin'); touched(); return true;
  };
  const rings = L.svg({ padding: .5 }).addTo(map);
  const near = p === 'y' ? stayQuery() : [...app.S.stops].reverse().find(X.hasPin) || (X.hasPin(app.S.trip) ? app.S.trip : null);
  if (la.value !== '') { const at = [+la.value, +ln.value], km = +off.value || 0; map.setView(at, km > 2 ? 10.5 : 12.5, { animate: false }); set(...at, { km, url: src.value }); }
  else { hint('Describe it above, or tap the map to drop a pin'); if (near) map.setView([near.lat, near.lng], 11, { animate: false }); }
  // A tapped spot takes its barangay's name, unless someone already typed one.
  map.on('click', async e => { const { lat, lng } = e.latlng; follow = false; clearTimeout(soon); if (await set(lat, lng) && !typed) { const n = await nameAt(lat, lng).catch(() => ''); if (mini === me && n) field.value = n; } });
  placeSearch(field, h => {
    typed = p !== 'w'; follow = p === 'w'; clearTimeout(soon); set(h.lat, h.lng, { zoom: 13, km: h.km || 0, url: h.url || '' });
    if (!h.est) field.value = p === 'l' ? h.area || h.name : [h.name, h.area].filter(Boolean).join(', ').slice(0, 160);
  }, {
    near,
    onGuess(hit, est) { clearTimeout(soon); const g = p === 'w' && hit || !hit && est; if (follow && g) soon = setTimeout(() => mini === me && set(g.lat, g.lng, { zoom: 13, km: g.km || 0 }), 450); },
    about: () => ({ name: ($('l-name') || $('y-name'))?.value.trim(), doing: $('s-title')?.value.trim() }),
    onText: async (v, now) => {
      typed = !!v && p !== 'w'; const at = X.parseLocation(v); clearTimeout(soon);
      if (at) { follow = p === 'w'; if (await set(at.lat, at.lng, { zoom: 13.5 }) && now()) field.value = at.name || await nameAt(at.lat, at.lng).catch(() => '') || 'Pinned spot'; return true; }
      if (/^https?:/.test(v)) { hint('That link has no coordinates in it. Open it and copy the full address, or describe the place.'); return true; }
      return false;
    },
  });
  me.set = set;
}
/** Fills the place field from a stop in the plan. */
export function fillPlace(s) { $('w-place').value = s.place || s.title; mini?.set(s.lat, s.lng, { zoom: 13, km: s.km }); }
