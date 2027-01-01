import { Fragment } from 'react';
import { clearSample, copyStop, go, goDay, hover, logPayment, newStop, openForm, openSpot, pick, toggleBooked, toggleStop } from '@/lib/actions';
import { clock, fmt, length, short, span, toClock, weekday, when } from '@/lib/dates';
import type { IconName } from '@/lib/icons';
import { cash, toPay } from '@/lib/money';
import { directionsUrl, dist, hasPin, km, town } from '@/lib/places';
import { byTime, CATS, clashes, dayStops, rushed } from '@/lib/plan';
import { usePlanner } from '@/lib/planner';
import { REGION } from '@/lib/region';
import { dayColor, days, openNights } from '@/lib/selectors';
import { plural, words } from '@/lib/text';
import type { Category, OpenTrip, Point, Stop } from '@/lib/types';
import { CATEGORY_ICON, Home, Icon, Mine, Scene, vars } from '../art';
import type { TabProps } from '../Sheet';

const cost = (list: Stop[]) => list.reduce((n, s) => n + (s.cost || 0), 0);

export function Plan({ S, ui }: TabProps) { return ui.day === 'all' ? <Overview S={S} /> : <Day S={S} date={ui.day} sel={ui.sel} />; }

/* ---------- all days ---------- */
function Overview({ S }: { S: OpenTrip }) {
  const [, left] = when(S.trip), where = town(S.trip) || town(S.stops.find(s => s.place));
  return <>
    <div className="banner" data-key="banner"><p><strong>{left.replace(/^\d+/, n => words(+n))}</strong><span>{where ? `${where} is waiting` : REGION.places}</span></p><div className="arch"><Scene hour={new Date().getHours()} /></div></div>
    {S.trip.sample && <div className="note" data-key="sample"><p>This is a sample. The towns and beaches are real; the people, prices and Carlo&apos;s family house are made up.</p><button type="button" className="small" onClick={clearSample}>Start our own</button></div>}
    <Reminders S={S} />
    <div className="dayrows">{days(S).map((d, i) => <DayRow key={d} S={S} date={d} n={i + 1} />)}</div>
    <OurPlaces S={S} />
  </>;
}
function DayRow({ S, date, n }: { S: OpenTrip; date: string; n: number }) {
  const list = dayStops(S.stops, date), from = town(list.find(s => s.place)), to = town(list.filter(s => s.place).at(-1)), sum = cost(list);
  const title = !list.length ? `Day ${n} is open` : from && to && from !== to ? `${from} to ${to}` : from || list[0].title;
  return <button type="button" className="dayrow" data-key={`d-${date}`} style={vars({ c: dayColor(S, date) })} onClick={() => goDay(date)}>
    <span className="date"><small>{weekday(date)}</small><b>{+date.slice(8)}</b></span>
    <span className="txt"><strong>{title}</strong><small>{list.length ? `${plural(list.length, 'activity', 'activities')}${sum ? `, ${cash(sum)}` : ''}` : 'Tap to add the first activity'}</small>
      {/* The hours from 5 AM to midnight, with the busy ones filled in. */}
      {!!list.length && <span className="busy" aria-hidden>{list.filter(s => s.start).map(s => { const [a, b] = span(s), l = Math.max(0, (a - 300) / 11.4); return <i key={s.id} style={{ left: `${l}%`, width: `${Math.min(100 - l, Math.max(3, (b - a) / 11.4))}%` }} />; })}</span>}
    </span><Icon name="chevron-right" />
  </button>;
}
function OurPlaces({ S }: { S: OpenTrip }) {
  return <section className="sect" data-key="ours">
    <div className="bar"><h3>Our places</h3><button type="button" className="small" onClick={() => openForm({ kind: 'place', item: {} })}><Icon name="map-pin-plus" size={17} />Add a location</button></div>
    {S.spots.length ? <ul className="rows">{S.spots.map(s => <li key={s.id} data-key={`o-${s.id}`}><button type="button" onClick={() => openSpot(s)}><Mine size={38} /><span className="txt"><strong>{s.name}</strong><small>{[s.place, s.km ? `Estimated, within about ${dist(s.km)}` : ''].filter(Boolean).join('. ')}</small></span><Icon name="chevron-right" /></button></li>)}</ul>
      : <p className="quiet">Going somewhere that is not on the map? Say what you know about it and its position is estimated.</p>}
  </section>;
}

/** What is still missing from the plan, most pressing first. Each one opens the place to fix it. */
function Reminders({ S }: { S: OpenTrip }) {
  const ds = days(S), nights = openNights(S), outside = S.stops.filter(s => !ds.includes(s.date)), clash = ds.find(d => clashes(dayStops(S.stops, d)).size);
  const unpinned = S.stops.find(s => !hasPin(s)), unbooked = S.stops.filter(s => s.cost && !s.booked).sort(byTime), empty = ds.find(d => !S.stops.some(s => s.date === d));
  const items: ([IconName, string, () => void] | false | undefined)[] = [
    nights.length > 0 && S.stops.length > 0 && ['moon', `No place to stay for ${plural(nights.length, 'night')}`, () => go('stays')],
    outside.length > 0 && ['calendar-days', `${plural(outside.length, 'activity is', 'activities are')} outside the trip dates`, () => openForm({ kind: 'stop', item: outside[0] })],
    !!clash && ['triangle-alert', `Times overlap on ${short(clash)}`, () => goDay(clash)],
    !S.people.length && ['users', 'Add who is coming', () => openForm({ kind: 'person', item: {} })],
    !S.trip.budget && ['wallet', 'Set a budget', () => openForm({ kind: 'trip', item: S.trip })],
    unbooked.length > 0 && ['ticket', `${unbooked.length} still to book`, () => pick(unbooked[0].id)],
    unpinned && ['map-pin', `Pin ${unpinned.title} on the map`, () => openForm({ kind: 'stop', item: unpinned })],
    S.stops.length > 0 && !!empty && ['plus', `${short(empty)} is empty`, () => goDay(empty)],
  ];
  const shown = items.filter(x => !!x); if (!shown.length) return null;
  return <div className="todo" data-key="todo" role="group" aria-label="Still to sort out">{shown.map(([icon, text, act]) => <button type="button" key={icon} onClick={act}><Icon name={icon} size={17} />{text}</button>)}</div>;
}

/* ---------- one day ---------- */
const STARTERS: [string, Category, string, string][] = [['Breakfast', 'food', '07:00', '08:00'], ['Something to see', 'sight', '09:00', '11:00'], ['A place to stay', 'stay', '14:00', '']];
function Day({ S, date, sel }: { S: OpenTrip; date: string; sel: string }) {
  const list = dayStops(S.stops, date), clash = clashes(list), sum = cost(list), name = fmt(date, { weekday: 'long' });
  return <>
    <div className="dayhead" data-key={`h-${date}`}><div><h2>{name}</h2><p>{list.length ? `${plural(list.length, 'activity', 'activities')}${sum ? `, ${cash(sum)} planned` : ''}` : 'Nothing planned yet'}</p></div>
      {list.filter(hasPin).length > 1 && <a className="small" href={directionsUrl(list)} target="_blank" rel="noopener"><Icon name="navigation" size={17} />Directions</a>}</div>
    {list.length ? <>
      <ol className="line">{gaps(list).map(({ s, gap, tight, free }, i) => <Fragment key={s.id}>
        {gap && <li className={`gap${tight ? ' tight' : ''}`} data-key={`g-${s.id}`}>{free ? <button type="button" aria-label={`Add something from ${clock(toClock(free[0]))}. ${gap}`} onClick={() => newStop({ date, start: toClock(free[0]), end: toClock(Math.min(free[0] + 60, free[1])) })}>{gap}<Icon name="plus" size={17} /></button> : gap}{tight && <em><Icon name="triangle-alert" size={15} />May be too little time to get there</em>}</li>}
        <StopRow S={S} s={s} n={i + 1} open={sel === s.id} clash={clash.has(s.id)} />
      </Fragment>)}</ol>
      <SleepCard S={S} date={date} />
      <button type="button" className="addrow" data-key="add" onClick={() => newStop()}><Icon name="plus" size={18} />Add to {name}</button>
    </> : <div className="starters" data-key={`st-${date}`}>{STARTERS.map(([title, cat, start, end]) => <button type="button" key={title} onClick={() => newStop({ cat, start, end }, true)}><Icon name={CATEGORY_ICON[cat]} size={22} /><span><strong>{title}</strong><small>{clock(start)}</small></span><Icon name="plus" size={18} /></button>)}</div>}
  </>;
}
/** What lies between each activity and the next: how far, how long, whether that is enough, and the free minutes that could be filled. */
function gaps(list: Stop[]) {
  let prev: Stop | null = null, pin: Point | null = null, timed: Stop | null = null;
  return list.map(s => {
    const far = pin && hasPin(s) ? km(pin, s) : 0, from = timed ? span(timed)[1] : 0, free = timed && s.start ? span(s)[0] - from : 0;
    // A ride already covers its own distance, so nothing is said about the trip there.
    const tight = !!prev && prev === timed && !!s.start && prev.cat !== 'travel' && s.cat !== 'travel' && hasPin(prev) && free >= 0 && rushed(far, free);
    if (hasPin(s)) pin = s; if (s.start) timed = s; prev = s;
    return { s, tight, free: free >= 30 ? [from, from + free] as const : null, gap: [far >= .1 && `${far < 10 ? far.toFixed(1) : Math.round(far)} km apart`, free >= 15 && `${length(free)} free`].filter(Boolean).join(', ') };
  });
}
function StopRow({ S, s, n, open, clash }: { S: OpenTrip; s: Stop; n: number; open: boolean; clash: boolean }) {
  const lit = usePlanner(p => p.hover.on === 'map' && p.hover.id === s.id), lasts = s.start && s.end ? length(span(s)[1] - span(s)[0]) : '', pinned = hasPin(s);
  return <li className={`stop${open ? ' open' : ''}${lit ? ' hover' : ''}`} data-key={`s-${s.id}`} onPointerEnter={() => hover(s.id, 'list')} onPointerLeave={() => hover('', 'list')}>
    <button type="button" className="row" aria-expanded={open} onClick={() => toggleStop(s)}>
      <span className="time">{s.start ? <>{clock(s.start)}{lasts && <small>{lasts}</small>}</> : 'Any time'}</span><span className={`n${pinned ? '' : ' off'}`}>{n}</span>
      <span className="txt"><strong>{s.title}</strong><small><Icon name={CATEGORY_ICON[s.cat]} size={15} />{s.place || CATS[s.cat]}</small>{clash && <em><Icon name="triangle-alert" size={15} />Overlaps another activity</em>}</span>
      <span className="side">{s.cost ? cash(s.cost) : ''}{s.booked && <span className="ok" title="Booked"><Icon name="check" size={14} /></span>}</span>
    </button>
    <div className="more" inert={!open}><div>
      {s.notes && <p>{s.notes}</p>}
      {!!s.km && pinned && <p className="approx"><Icon name="circle-dashed" size={17} />The pin is an estimate, within about {dist(s.km)}.</p>}
      <div className="acts">
        <button type="button" className={`small${s.booked ? ' done' : ''}`} aria-pressed={s.booked} onClick={e => toggleBooked(s, e.currentTarget)}><Icon name="check" size={17} />{s.booked ? 'Booked' : 'Mark booked'}</button>
        <button type="button" className="small" onClick={() => openForm({ kind: 'stop', item: s })}><Icon name="pencil" size={17} />Edit</button>
        <button type="button" className="small" onClick={() => copyStop(s)}><Icon name="plus" size={17} />Duplicate</button>
        {!!s.cost && toPay(s, S.expenses) > 0 && <button type="button" className="small" onClick={() => logPayment(s)}><Icon name="receipt" size={17} />Log payment</button>}
        {pinned && <a className="small" href={directionsUrl([s])} target="_blank" rel="noopener"><Icon name="navigation" size={17} />Open in Maps</a>}
      </div>
    </div></div>
  </li>;
}
/** Shown under a day that ends with nowhere to sleep. */
function SleepCard({ S, date }: { S: OpenTrip; date: string }) {
  if (!openNights(S).includes(date)) return null;
  return <button type="button" className="sleep" data-key="sleep" onClick={() => go('stays')}><Home id={`night${date}`} kind="house" /><span className="txt"><strong>Where are you sleeping?</strong><small>No place to stay for this night yet</small></span><Icon name="chevron-right" /></button>;
}
