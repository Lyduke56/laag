// HTML for each view. No events and no storage here; app.js handles clicks through data attributes.
import * as X from './logic.js';
import { app, days, dayColor, personColor, person, cash, fmt, short, clock, plural, town, avatar, today, ICON, openNights, lastPin, stayQuery, units, savedIds, findHome } from './state.js';
import { icon } from './icons.js';
import { sticker, scene, home, mine } from './art.js';
import * as Y from './stays.js';
import { REGION } from './region.js';
const { esc, CATS } = X;
export const HOUR = 52;

export function when(t) {
  const n = X.daysBetween(t.start, t.end) + 1, to = X.daysBetween(today(), t.start);
  const range = t.start === t.end ? fmt(t.start, { month: 'short', day: 'numeric' }) : `${short(t.start)} to ${short(t.end)}`;
  return [range, to > 1 ? `${to} days to go` : to === 1 ? 'Starts tomorrow' : today() <= t.end ? `Day ${1 - to} of ${n}` : 'Finished'];
}

export function headView() {
  const { S } = app, t = S.trip; if (!t) return '';
  const [range, left] = when(t), banner = app.ui.tab === 'plan' && app.ui.day === 'all', shown = S.people.slice(0, S.people.length > 3 ? 2 : 3);
  return `<div class="top"><div><h1>${esc(t.name)}</h1><p>${esc(range)}${banner ? '' : `<span class="left">${esc(left)}</span>`}</p></div>
    <button class="avs" data-tab="group" aria-label="${S.people.length ? `See the group: ${plural(S.people.length, 'person', 'people')}` : 'Add people'}">${shown.map(p => avatar(p.id)).join('')}${S.people.length > 3 ? `<span class="av rest">+${S.people.length - 2}</span>` : ''}${S.people.length ? '' : icon('users')}</button>
    <button class="round" data-act="settings" aria-label="Trip settings">${icon('settings-2')}</button></div>${app.ui.tab === 'plan' ? strip() : ''}`;
}
function strip() {
  const { S, ui } = app;
  return `<div class="strip" role="group" aria-label="Days"><button data-day="all" class="all" aria-pressed="${ui.day === 'all'}">All<br>days</button>${days().map(d => {
    const n = S.stops.filter(s => s.date === d).length;
    return `<button data-day="${d}" style="--c:${dayColor(d)}" aria-pressed="${ui.day === d}" class="${d === today() ? 'now' : ''}" aria-label="${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${plural(n, 'activity', 'activities')}"><small>${fmt(d, { weekday: 'short' })}</small><b>${+d.slice(8)}</b><i style="width:${Math.min(n, 5) * 5}px"></i></button>`;
  }).join('')}</div>`;
}

/* ---------- plan ---------- */
export const plan = () => app.ui.day === 'all' ? overview() : dayView(app.ui.day);

const sum = list => list.reduce((n, s) => n + (s.cost || 0), 0);
function overview() {
  const { S } = app, out = S.stops.filter(s => !days().includes(s.date));
  const [, left] = when(S.trip), where = town(S.trip) || town(S.stops.find(s => s.place));
  return `<div class="banner" data-key="banner"><p><strong>${esc(left.replace(/^\d+/, n => X.words(+n)))}</strong>${where ? `<span>${esc(where)} is waiting</span>` : `<span>${REGION.places}</span>`}</p><div class="arch">${scene(new Date().getHours())}</div></div>${S.trip.sample ? `<div class="note" data-key="sample"><p>This is a sample. The towns and beaches are real; the people, prices and Carlo's family house are made up.</p><button class="small" data-act="fresh">Start our own</button></div>` : ''}
    ${todo(out)}
    <div class="dayrows">${days().map((d, i) => {
      const list = X.dayStops(S.stops, d), a = town(list.find(s => s.place)), b = town(list.filter(s => s.place).at(-1));
      return `<button class="dayrow" data-key="d-${d}" data-day="${d}" style="--c:${dayColor(d)}"><span class="date"><small>${fmt(d, { weekday: 'short' })}</small><b>${+d.slice(8)}</b></span>
        <span class="txt"><strong>${esc(!list.length ? `Day ${i + 1} is open` : a && b && a !== b ? `${a} to ${b}` : a || list[0].title)}</strong><small>${list.length ? `${plural(list.length, 'activity', 'activities')}${sum(list) ? `, ${esc(cash(sum(list)))}` : ''}` : 'Tap to add the first activity'}</small>
        ${list.length ? `<span class="busy" aria-hidden="true">${list.filter(s => s.start).map(s => { const [p, q] = X.span(s), l = Math.max(0, (p - 300) / 11.4); return `<i style="left:${l}%;width:${Math.min(100 - l, Math.max(3, (q - p) / 11.4))}%"></i>`; }).join('')}</span>` : ''}</span>${icon('chevron-right')}</button>`;
    }).join('')}</div>${ourPlaces()}`;
}
function ourPlaces() {
  const list = app.S.spots;
  return `<section class="sect" data-key="ours"><div class="bar"><h3>Our places</h3><button class="small" data-act="place">${icon('map-pin-plus', 17)}Add a location</button></div>${list.length ? `<ul class="rows">${list.map(s => `<li data-key="o-${esc(s.id)}"><button data-spot="${esc(s.id)}">${mine(38)}<span class="txt"><strong>${esc(s.name)}</strong><small>${esc(s.place)}${s.km ? `${s.place ? '. ' : ''}Estimated, within about ${X.dist(s.km)}` : ''}</small></span>${icon('chevron-right')}</button></li>`).join('')}</ul>` : '<p class="quiet">Going somewhere that is not on the map? Say what you know about it and its position is estimated.</p>'}</section>`;
}
function todo(out) {
  const { S } = app, items = [], open = days().filter(d => !S.stops.some(s => s.date === d));
  const clash = days().find(d => X.clashes(X.dayStops(S.stops, d)).size), unpinned = S.stops.find(s => !X.hasPin(s)), book = S.stops.filter(s => s.cost && !s.booked).sort(X.byTime);
  if (out.length) items.push(`<button data-stop="${esc(out[0].id)}">${icon('calendar-days', 17)}${plural(out.length, 'activity is', 'activities are')} outside the trip dates</button>`);
  if (clash) items.push(`<button data-day="${clash}">${icon('triangle-alert', 17)}Times overlap on ${short(clash)}</button>`);
  if (!S.people.length) items.push(`<button data-act="person">${icon('users', 17)}Add who is coming</button>`);
  if (!S.trip.budget) items.push(`<button data-act="edittrip">${icon('wallet', 17)}Set a budget</button>`);
  const nights = openNights(); if (nights.length && S.stops.length) items.unshift(`<button data-sleep="${nights[0]}">${icon('moon', 17)}Find a place for ${plural(nights.length, 'night')}</button>`);
  if (book.length) items.push(`<button data-pick="${esc(book[0].id)}">${icon('ticket', 17)}${book.length} still to book</button>`);
  if (unpinned) items.push(`<button data-stop="${esc(unpinned.id)}">${icon('map-pin', 17)}Pin ${esc(unpinned.title)} on the map</button>`);
  if (S.stops.length && open.length) items.push(`<button data-day="${open[0]}">${icon('plus', 17)}${short(open[0])} is empty</button>`);
  return items.length ? `<div class="todo" data-key="todo" role="group" aria-label="Still to sort out">${items.join('')}</div>` : '';
}

function dayView(d) {
  const { S, ui } = app, list = X.dayStops(S.stops, d), clash = X.clashes(list), url = X.directionsUrl(list), cost = sum(list);
  let prev = null, last = null;
  const rows = list.map((s, i) => {
    const far = prev && X.hasPin(s) ? X.km(prev, s) : 0; if (X.hasPin(s)) prev = s;
    const gap = last && s.start ? X.span(s)[0] - X.span(last)[1] : 0; if (s.start) last = s;
    const between = [far >= .1 && `${far < 10 ? far.toFixed(1) : Math.round(far)} km apart`, last && gap >= 15 && `${X.length(gap)} free`].filter(Boolean).join(', ');
    const open = ui.sel === s.id, long = s.start && s.end ? X.length(X.span(s)[1] - X.span(s)[0]) : '';
    return `${between ? `<li class="gap" data-key="g-${esc(s.id)}">${between}</li>` : ''}<li class="stop ${open ? 'open' : ''}" data-key="s-${esc(s.id)}" data-hover="${esc(s.id)}">
      <button class="row" data-sel="${esc(s.id)}" aria-expanded="${open}"><span class="time">${s.start ? `${clock(s.start)}${long ? `<small>${long}</small>` : ''}` : 'Any time'}</span><span class="n ${X.hasPin(s) ? '' : 'off'}">${i + 1}</span>
      <span class="txt"><strong>${esc(s.title)}</strong><small>${icon(ICON[s.cat], 15)}${esc(s.place || CATS[s.cat])}</small>${clash.has(s.id) ? `<em>${icon('triangle-alert', 15)}Overlaps another activity</em>` : ''}</span>
      <span class="side">${s.cost ? esc(cash(s.cost)) : ''}${s.booked ? `<span class="ok" title="Booked">${icon('check', 14)}</span>` : ''}</span></button>
      <div class="more" ${open ? '' : 'inert'}><div>${s.notes ? `<p>${esc(s.notes)}</p>` : ''}${s.km && X.hasPin(s) ? `<p class="approx">${icon('circle-dashed', 17)}The pin is an estimate, within about ${X.dist(s.km)}.</p>` : ''}<div class="acts"><button class="small ${s.booked ? 'done' : ''}" data-book="${esc(s.id)}" aria-pressed="${s.booked}">${icon('check', 17)}${s.booked ? 'Booked' : 'Mark booked'}</button><button class="small" data-stop="${esc(s.id)}">${icon('pencil', 17)}Edit</button>${s.cost && X.toPay(s, S.expenses) ? `<button class="small" data-pay="${esc(s.id)}">${icon('receipt', 17)}Log payment</button>` : ''}${X.hasPin(s) ? `<a class="small" href="${esc(X.directionsUrl([s]))}" target="_blank" rel="noopener">${icon('navigation', 17)}Open in Maps</a>` : ''}</div></div></div></li>`;
  }).join('');
  return `<div class="dayhead" data-key="h-${d}"><div><h2>${fmt(d, { weekday: 'long' })}</h2><p>${list.length ? `${plural(list.length, 'activity', 'activities')}${cost ? `, ${esc(cash(cost))} planned` : ''}` : 'Nothing planned yet'}</p></div>${list.filter(X.hasPin).length > 1 ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">${icon('navigation', 17)}Directions</a>` : ''}</div>
    ${rows ? `<ol class="line">${rows}</ol>${sleepCard(d)}<button class="addrow" data-key="add" data-act="add">${icon('plus', 18)}Add to ${fmt(d, { weekday: 'long' })}</button>` : `<div class="starters" data-key="st-${d}">${[['Breakfast', 'food', '07:00', '08:00'], ['Something to see', 'sight', '09:00', '11:00'], ['A place to stay', 'stay', '14:00', '']].map(([a, c, s, e]) => `<button data-start="${c},${s},${e}">${icon(ICON[c], 22)}<span><strong>${a}</strong><small>${clock(s)}</small></span>${icon('plus', 18)}</button>`).join('')}</div>`}`;
}

/** Shown under a day that ends with nowhere to sleep. */
function sleepCard(d) {
  const p = lastPin(d); if (!p || !openNights().includes(d)) return '';
  const r = Y.areaRate(p, Y.sizeFor(app.S.people.length || 2));
  return `<button class="sleep" data-key="sleep" data-sleep="${d}">${home(`night${d}`, 'house')}<span class="txt"><strong>Sleep near ${esc(town(p) || p.title)}</strong><small>About ${esc(cash(r.lo))} to ${esc(cash(r.hi))} a night</small></span>${icon('chevron-right')}</button>`;
}

/* ---------- stays ---------- */
const peso = n => n >= 10000 ? `₱${Math.round(n / 1000)}k` : n >= 1000 ? `₱${(n / 1000).toFixed(1).replace('.0', '')}k` : `₱${n}`;
/** Everything the Stays tab and its map need, worked out once. */
export function stayResults() {
  const q = stayQuery(), saved = savedIds(), own = app.S.stays.filter(s => !s.ref).map(s => ({ ...s, area: s.place, own: true, off: s.km, lat: s.lat ?? q.lat, lng: s.lng ?? q.lng }));
  // Nothing inside the circle? Widen it to the nearest place, up to 25 km, and say so.
  let { list, next } = Y.near(q, q.size, q.radius, own), reach = q.radius; const area = Y.areaRate(q, q.size);
  if (!list.length && next?.km <= 25) { reach = Math.ceil(next.km + 1); ({ list, next } = Y.near(q, q.size, reach, own)); }
  // Saved places always show under "Saved", however far away they are.
  const all = q.kind === 'saved' ? Y.near(q, q.size, 9e3, own).list.filter(b => saved.has(b.id)) : list.filter(b => Y.fits(b, q.kind, saved));
  return { q, saved, area, next, reach, inside: list.length, list: all.map(b => ({ ...b, tag: peso(Y.middle(b)) })) };
}
const KIND_ICON = { all: 'search', tower: 'building-2', beach: 'palmtree', house: 'house', cheap: 'coins', air: 'plane', saved: 'heart' };
export const out = q => X.addDays(q.in, q.nights);
export const placeText = q => q.area && !q.name.includes(q.area) ? `${q.name}, ${q.area}` : q.name;
const total = (b, q) => Y.middle(b) * q.nights * (b.own ? 1 : units(q));
export function stays() {
  const { S } = app, { q, saved, area, next, reach, inside, list } = stayResults(), size = Y.SIZES[q.size][0].toLowerCase(), n = units(q), live = Y.links(placeText(q), q.in, out(q), q.guests);
  const from = [...new Map(days().slice(0, -1).map(d => [d, lastPin(d)]).filter(([, p]) => p).map(([d, p]) => [`${p.lat.toFixed(2)},${p.lng.toFixed(2)}`, [d, p]])).values()];
  const metro = X.km(q, { lat: 10.31, lng: 123.92 }) < 18 && Y.sinulog(q.in, q.nights);
  return `<button class="pill" data-key="pill" data-act="where"><span><strong>${esc(q.name)}</strong><small>${short(q.in)} to ${short(out(q))}, ${plural(q.guests, 'guest')}, ${size}</small></span><i>Change</i></button>
    ${from.length ? `<div class="todo" data-key="from" role="group" aria-label="Search near your plan">${from.map(([d, p]) => `<button data-near="${d}" style="--c:${dayColor(d)}" aria-pressed="${X.km(p, q) < .3}"><i class="dotc"></i>${fmt(d, { weekday: 'short' })} night, ${esc(town(p) || p.title)}</button>`).join('')}</div>` : ''}
    <div class="kinds" data-key="kinds" role="group" aria-label="Kind of place">${Y.KINDS.map(([k, name]) => `<button data-kind="${k}" aria-pressed="${q.kind === k}">${icon(KIND_ICON[k], 23)}<span>${name}${k === 'saved' && saved.size ? ` (${saved.size})` : ''}</span></button>`).join('')}</div>
    ${q.kind === 'saved' ? '' : `<section class="guess" data-key="guess"><h2>${esc(cash(area.lo))} to ${esc(cash(area.hi))} a night</h2><p>What ${q.size > 1 ? `${size} usually cost` : `a ${size} usually costs`} around ${esc(area.name)}.${n > 1 ? ` You would need ${n} for ${q.guests} people.` : ''}</p>
      <div class="scale" aria-hidden="true"><i style="left:${(area.mid - area.lo) / (area.hi - area.lo) * 100}%"></i></div><p class="ends" aria-hidden="true"><span>Lower</span><span>Most pay about ${esc(cash(area.mid))}</span><span>Higher</span></p>
      ${metro ? `<p class="warn">${icon('triangle-alert', 17)}These dates touch Sinulog weekend. Cebu City fills up and prices climb, so book early.</p>` : ''}
      <div class="live"><a class="small" href="${esc(live.airbnb)}" target="_blank" rel="noopener">Live on Airbnb${icon('external-link', 16)}</a><a class="small" href="${esc(live.booking)}" target="_blank" rel="noopener">Live on Booking.com${icon('external-link', 16)}</a></div></section>`}
    <div class="bar" data-key="count"><h3>${q.kind === 'saved' ? 'Saved by the group' : list.length ? reach > q.radius ? `Nearest places, within ${reach} km` : `${plural(list.length, 'place')} within ${reach} km` : inside ? 'None of that kind here' : `No known building within ${q.radius} km`}</h3><button class="small" data-act="found">${icon('plus', 17)}Add your own</button></div>
    ${list.length ? `<div class="cards">${list.map(b => card(b, q, saved)).join('')}</div><p class="fine" data-key="fine">Pictures are drawings, not photos. Prices are estimates from public pages read in ${Y.CHECKED}, and pins mark the street or barangay. Check the live price before you book.</p>`
    : `<div class="nothing" data-key="none">${sticker(q.kind === 'saved' ? 'beach' : 'tarsier', 96)}<p>${q.kind === 'saved' ? 'Tap the heart on a place to save it here, then vote on it together.' : `Nothing is listed here, but the usual price above still holds. If you know a place, add it with whatever you know: its spot and price are estimated for you.`}</p>${q.kind === 'saved' ? '' : `<div class="live middle"><button class="go" data-act="found">Add a place</button>${next ? `<button class="small" data-act="wider">Nearest listed, ${Math.round(next.km)} km away</button>` : ''}</div>`}</div>`}`;
}
function card(b, q, saved) {
  const mine = app.S.stays.find(s => (s.ref || s.id) === b.id), t = total(b, q);
  return `<article class="card" data-key="r-${esc(b.id)}" data-hover="${esc(b.id)}"><button class="open" data-home="${esc(b.id)}"><span class="pic">${home(b.id, b.kind)}</span>
    <strong>${esc(b.name)}</strong><small>${b.km < 1 ? 'Under 1 km' : `${b.km.toFixed(b.km < 10 ? 1 : 0)} km`} away${b.area ? `, ${esc(b.area)}` : ''}</small>${b.own || b.perks ? `<em>${b.own ? `Added by the group${b.off ? ', spot estimated' : ''}` : esc(b.perks)}</em>` : ''}<span class="price"><b>${b.lo === b.hi ? esc(cash(b.lo)) : `${esc(cash(b.lo))} to ${esc(cash(b.hi))}`}</b> a night</span><small>About ${esc(cash(Math.round(t / q.guests)))} each for ${plural(q.nights, 'night')}</small></button>
    <button class="heart" data-heart="${esc(b.id)}" aria-pressed="${saved.has(b.id)}" aria-label="${saved.has(b.id) ? 'Remove' : 'Save'} ${esc(b.name)}">${icon('heart', 22)}</button>
    ${mine && app.S.people.length ? `<div class="votes" role="group" aria-label="Who likes ${esc(b.name)}">${app.S.people.map(p => `<button data-vote="${esc(mine.id)},${esc(p.id)}" aria-pressed="${mine.votes.includes(p.id)}" aria-label="${esc(p.name)} likes it">${avatar(p.id)}</button>`).join('')}<small>${X.likes(mine, app.S.people).length ? `${X.likes(mine, app.S.people).length} of ${app.S.people.length} like it` : 'Tap to vote'}</small></div>` : ''}</article>`;
}

/* ---------- calendar ---------- */
export function calendar() {
  const { ui } = app;
  return `<div class="bar" data-key="bar"><h2>Calendar</h2><div class="seg" role="group" aria-label="Calendar layout"><button data-cal="hours" aria-pressed="${ui.cal === 'hours'}">Hours</button><button data-cal="month" aria-pressed="${ui.cal === 'month'}">Month</button></div></div>${ui.cal === 'month' ? months() : hours()}`;
}
export function hourRange() {
  const timed = app.S.stops.filter(s => s.start && days().includes(s.date));
  return [Math.min(6, ...timed.map(s => Math.floor(X.mins(s.start) / 60))), Math.max(22, ...timed.map(s => Math.min(24, Math.ceil(X.span(s)[1] / 60))))];
}
function hours() {
  const { S } = app, ds = days(), [h0, h1] = hourRange(), px = HOUR / 60, now = new Date(), nowTop = (now.getHours() * 60 + now.getMinutes() - h0 * 60) * px;
  const ev = (s, st = '', tight) => `<button class="ev ${tight ? 'tight' : ''}" data-key="e-${esc(s.id)}" data-stop="${esc(s.id)}" style="--c:${dayColor(s.date)};${st}"><strong>${esc(s.title)}</strong><small>${s.start ? clock(s.start) : 'Any time'}</small></button>`;
  return `<p class="hint" data-key="hint">Drag an activity to move it. Tap an empty slot to add one.</p><div class="grid" data-key="grid" tabindex="0" role="region" aria-label="Schedule by day and hour" style="--n:${ds.length}">
    <div class="gh hr"></div>${ds.map(d => `<button class="gh" data-day="${d}" style="--c:${dayColor(d)}"><small>${fmt(d, { weekday: 'short' })}</small><b>${+d.slice(8)}</b></button>`).join('')}
    <div class="any hr">Any time</div>${ds.map(d => `<div class="any">${X.dayStops(S.stops, d).filter(s => !s.start).map(s => ev(s)).join('')}</div>`).join('')}
    <div class="hr hrs">${Array.from({ length: h1 - h0 }, (_, i) => `<span>${(h0 + i) % 12 || 12} ${(h0 + i) % 24 < 12 ? 'AM' : 'PM'}</span>`).join('')}</div>
    ${ds.map(d => `<div class="col" data-col="${d}" style="height:${(h1 - h0) * HOUR}px">${d === today() && nowTop > 0 ? `<i class="nowline" style="top:${nowTop}px"></i>` : ''}${X.lanes(X.dayStops(S.stops, d), 52).map(({ s, a, b, lane, of }) => ev(s, `top:${(a - h0 * 60) * px}px;height:${(Math.min(b, h1 * 60) - a) * px - 2}px;left:${lane / of * 100}%;width:calc(${100 / of}% - 3px)`, b - a < 75)).join('')}</div>`).join('')}</div>`;
}
/** One month as buttons. `cell(date)` returns the attributes and extra content for each day. */
export function monthGrid(ym, cell) {
  const [y, m] = ym.split('-').map(Number), last = new Date(y, m, 0).getDate();
  return `<div class="mon">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span aria-hidden="true">${d}</span>`).join('')}${'<span></span>'.repeat(new Date(y, m - 1, 1).getDay())}${Array.from({ length: last }, (_, i) => { const d = X.iso(new Date(y, m - 1, i + 1)), [attrs, extra = ''] = cell(d); return `<button type="button" ${attrs} aria-label="${fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}"><b>${i + 1}</b>${extra}</button>`; }).join('')}</div>`;
}
export const monthName = ym => new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
function months() {
  const { S } = app, ds = days();
  return [...new Set(ds.map(d => d.slice(0, 7)))].map(ym => `<section data-key="m-${ym}" class="big"><h3>${monthName(ym)}</h3>${monthGrid(ym, d => {
    const list = X.dayStops(S.stops, d), on = ds.includes(d);
    return [`${on ? `data-day="${d}" style="--c:${dayColor(d)}" class="in"` : 'disabled'}`, on ? `<span class="evs">${list.slice(0, 3).map(s => `<i>${esc(s.title)}</i>`).join('')}${list.length > 3 ? `<u>+${list.length - 3} more</u>` : ''}</span>` : ''];
  })}</section>`).join('');
}

/* ---------- budget ---------- */
const figure = (id, n) => `<span class="fig"><span class="cur">₱</span><span data-count="${n}" data-id="${id}"></span></span>`;
export function budget() {
  const { S } = app, b = X.budget(S.trip, S.stops, S.expenses), need = b.spent + b.upcoming, whole = Math.max(b.total, need) || 1, over = b.total && b.left < 0;
  const cats = Object.entries(b.cats).filter(([, c]) => c.spent + c.upcoming).sort((x, y) => y[1].spent + y[1].upcoming - x[1].spent - x[1].upcoming), top = Math.max(1, ...cats.map(([, c]) => c.spent + c.upcoming));
  const log = S.expenses.filter(e => !e.transfer).sort((x, y) => y.date.localeCompare(x.date));
  const a = b.spent / whole * 100, c = b.upcoming / whole * 100;
  return `<div class="cols"><section data-key="b1"><div class="ring ${over ? 'over' : ''}"><svg viewBox="0 0 120 120" role="img" aria-label="Spent ${esc(cash(b.spent))}, planned ${esc(cash(b.upcoming))}, budget ${esc(cash(b.total))}"><g fill="none" stroke-width="5" transform="rotate(-90 60 60)"><circle cx="60" cy="60" r="52" class="r0"/><circle cx="60" cy="60" r="52" pathLength="100" class="r2" data-id="arc2" data-arc="${c},${a}"/><circle cx="60" cy="60" r="52" pathLength="100" class="r1" data-id="arc1" data-arc="${a},0"/></g></svg>
      <div>${b.total ? `${figure('left', Math.abs(b.left))}<small>${over ? 'over budget' : 'left to plan'}</small>` : `${figure('left', need)}<small>expected cost</small>`}</div></div>
      <dl class="keys"><div><dt><i class="k1"></i>Spent</dt><dd>${figure('spent', b.spent)}</dd></div><div><dt><i class="k2"></i>Planned</dt><dd>${figure('plan', b.upcoming)}</dd></div>${S.people.length ? `<div><dt>Each person</dt><dd>${figure('each', Math.round(need / S.people.length))}</dd></div>` : ''}</dl>
      ${b.total ? '' : '<button class="small" data-act="edittrip">Set a group budget</button>'}</section>
    <section data-key="b2"><h3>Where it goes</h3>${cats.length ? `<div class="cats">${cats.map(([k, v]) => `<div><span class="tile">${icon(ICON[k], 18)}</span><div><p><b>${CATS[k]}</b><span>${esc(cash(v.spent + v.upcoming))}</span></p><div class="track"><i class="k1" data-id="w1${k}" data-w="${v.spent / top * 100}"></i><i class="k2" data-id="w2${k}" data-w="${v.upcoming / top * 100}"></i></div></div></div>`).join('')}</div>` : '<p class="quiet">Add a cost to an activity, or log an expense, to see the breakdown.</p>'}</section></div>
    <section data-key="b3" class="sect"><div class="bar"><h3>Expenses</h3><button class="small" data-act="expense">${icon('plus', 17)}Log expense</button></div>${log.length ? `<ul class="rows">${log.map(e => `<li data-key="x-${esc(e.id)}"><button data-expense="${esc(e.id)}">${avatar(e.payer)}<span class="txt"><strong>${esc(e.title)}</strong><small>${esc(person(e.payer))} paid${e.date ? ` on ${short(e.date)}` : ''}, split ${plural(e.split.length, 'way')}</small></span><span class="amt">${esc(cash(e.amount))}</span></button></li>`).join('')}</ul>` : `<div class="nothing">${sticker('pig', 96)}<p>Nothing logged yet. Log what someone paid and the split is worked out for you.</p></div>`}</section>`;
}

/* ---------- group ---------- */
export function group() {
  const { S } = app, bal = X.balances(S.people, S.expenses), pay = X.settle(bal), max = Math.max(1, ...Object.values(bal).map(Math.abs)), back = S.expenses.filter(e => e.transfer);
  return `<section data-key="g1"><div class="bar"><h2>The group</h2><button class="small" data-act="person">${icon('plus', 17)}Add person</button></div>${S.people.length ? `<ul class="rows people">${S.people.map(p => {
    const v = bal[p.id];
    return `<li data-key="p-${esc(p.id)}"><button data-person="${esc(p.id)}">${avatar(p.id, 'big')}<span class="txt"><strong>${esc(p.name)}</strong><span class="bal" aria-hidden="true"><i class="${v < 0 ? 'neg' : 'pos'}" data-id="bal${esc(p.id)}" data-w="${Math.abs(v) / max * 50}"></i></span></span><span class="amt"><small>${v > 0 ? 'gets back' : v < 0 ? 'owes' : 'all square'}</small>${v ? esc(cash(Math.abs(v) / 100)) : ''}</span></button></li>`;
  }).join('')}</ul>` : `<div class="nothing">${sticker('jeep', 96)}<p>Add everyone who is coming. Costs are split between them.</p></div>`}</section>
    <section data-key="g2" class="sect"><h3>Settle up</h3>${pay.length ? `<ul class="rows">${pay.map(p => `<li class="settle" data-key="t-${esc(p.from + p.to)}">${avatar(p.from)}${icon('arrow-right', 17)}${avatar(p.to)}<span class="txt"><strong>${esc(person(p.from))} pays ${esc(person(p.to))}</strong><small>${esc(cash(p.amount))}</small></span><button class="small" data-settle="${esc(`${p.from},${p.to},${p.amount}`)}">${icon('check', 17)}Paid</button></li>`).join('')}</ul>` : `<p class="quiet">${S.expenses.length ? 'Everyone is square.' : 'Once expenses are logged, the fewest payments to even things out show here.'}</p>`}
    ${back.length ? `<h3 class="sub">Paid back</h3><ul class="rows">${back.map(e => `<li class="settle" data-key="k-${esc(e.id)}">${avatar(e.payer)}${icon('arrow-right', 17)}${avatar(e.split[0])}<span class="txt"><strong>${esc(person(e.payer))} paid ${esc(person(e.split[0]))}</strong><small>${esc(cash(e.amount))}${e.date ? `, ${short(e.date)}` : ''}</small></span><button class="small" data-unsettle="${esc(e.id)}">Undo</button></li>`).join('')}</ul>` : ''}</section>`;
}

/* ---------- first screen ---------- */
export const hero = tour => `<div class="hero" data-key="hero"><h1>Where are we going?</h1><p>Cebu and Bohol, planned together: the days, the map, the money and where to sleep.</p>
  <div class="find"><label for="find" class="sr">Search a beach, town or barangay</label>${icon('search')}<input id="find" autocomplete="off" placeholder="Search a beach, town or barangay"><div id="found"></div></div>
  <div class="tour" role="group" aria-label="Popular places">${tour.map(([n, , , , k], i) => `<button data-tour="${i}">${sticker(k, 74)}<b>${esc(n)}</b></button>`).join('')}</div>
  <div class="cta"><button class="go" data-act="newtrip" id="begin">Start planning</button><button class="plain" data-act="sample">See a sample trip</button></div></div>`;
