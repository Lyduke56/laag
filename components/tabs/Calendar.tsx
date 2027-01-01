import { useRef } from 'react';
import { useCalendarDrag, type Lifted } from '@/hooks/useCalendarDrag';
import { goDay, newStop, openForm, setCalendar } from '@/lib/actions';
import { clock, hours, mins, monthName, toClock, today, weekday } from '@/lib/dates';
import { clashes, dayStops, hourRange, lanes } from '@/lib/plan';
import { dayColor, days } from '@/lib/selectors';
import type { OpenTrip, Stop } from '@/lib/types';
import { vars } from '../art';
import { MonthGrid } from '../MonthGrid';
import type { TabProps } from '../Sheet';

const HOUR = 52; // pixels; the stylesheet draws the lines at the same height

export function Calendar({ S, ui }: TabProps) {
  return <>
    <div className="bar" data-key="bar"><h2>Calendar</h2><div className="seg" role="group" aria-label="Calendar layout">
      <button type="button" aria-pressed={ui.cal === 'hours'} onClick={() => setCalendar('hours')}>Hours</button><button type="button" aria-pressed={ui.cal === 'month'} onClick={() => setCalendar('month')}>Month</button></div></div>
    {ui.cal === 'month' ? <Months S={S} /> : <Hours S={S} />}
  </>;
}

function Hours({ S }: { S: OpenTrip }) {
  const grid = useRef<HTMLDivElement>(null), lifted = useCalendarDrag(grid, S.stops, HOUR);
  const ds = days(S), [first, last] = hourRange(S.stops, ds), px = HOUR / 60, now = new Date(), nowTop = (now.getHours() * 60 + now.getMinutes() - first * 60) * px;
  const addAt = (e: React.MouseEvent<HTMLElement>, date: string) => {
    if (e.target !== e.currentTarget) return;
    const m = first * 60 + Math.max(0, Math.floor((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR * 2)) * 30;
    newStop({ date, start: toClock(m), end: toClock(m + 60) });
  };
  const loose = ds.some(d => S.stops.some(s => s.date === d && !s.start)), held = lifted?.way === 'place' ? S.stops.find(s => s.id === lifted.id) : undefined;
  return <>
    <p className="hint" data-key="hint">Drag to move, pull the bottom edge to change how long, or tap an empty slot to add.</p>
    <div className="grid" data-key="grid" ref={grid} data-first={first} tabIndex={0} role="region" aria-label="Schedule by day and hour" style={vars({ n: ds.length })}>
      <div className="gh hr" />{ds.map(d => <button type="button" className={`gh${d === today() ? ' now' : ''}`} key={d} style={vars({ c: dayColor(S, d) })} onClick={() => goDay(d)}><small>{weekday(d)}</small><b>{+d.slice(8)}</b></button>)}
      {loose && <><div className="any hr">Any time</div>{ds.map(d => <div className="any" key={d}>{dayStops(S.stops, d).filter(s => !s.start).map(s => <Event key={s.id} S={S} s={s} away={held?.id === s.id} />)}
        {held && lifted && !lifted.start && lifted.date === d && held.date !== d && <Event S={S} s={held} lifted={lifted} ghost />}</div>)}</>}
      <div className="hr hrs">{Array.from({ length: last - first }, (_, i) => <span key={i}>{(first + i) % 12 || 12} {(first + i) % 24 < 12 ? 'AM' : 'PM'}</span>)}</div>
      {ds.map(d => { const list = dayStops(S.stops, d), clash = clashes(list); return <div className="col" key={d} data-col={d} style={{ height: (last - first) * HOUR }} onClick={e => addAt(e, d)}>
        {d === today() && nowTop > 0 && <i className="nowline" style={{ top: nowTop }} />}
        {lanes(list, 52).map(({ s, a, b, lane, of }) => { const mine = lifted?.id === s.id ? lifted : undefined, to = mine?.way === 'end' ? mins(mine.end) + (mins(mine.end) <= a ? 1440 : 0) : Math.min(b, last * 60); return <Event key={s.id} S={S} s={s} long={to - a} clash={clash.has(s.id)} lifted={mine}
          style={{ top: (a - first * 60) * px, height: (to - a) * px - 2, left: `${lane / of * 100}%`, width: `calc(${100 / of}% - 3px)` }} />; })}
        {held && lifted?.start && lifted.date === d && <Event S={S} s={held} long={60} lifted={lifted} ghost style={{ top: (mins(lifted.start) - first * 60) * px, height: HOUR - 2, left: 0, width: 'calc(100% - 3px)' }} />}
      </div>; })}
    </div>
  </>;
}
type EventProps = { S: OpenTrip; s: Stop; /** Minutes it is tall. */ long?: number; clash?: boolean; style?: React.CSSProperties; lifted?: Lifted; /** Shows where an activity would land, while the real one waits. */ ghost?: boolean; away?: boolean };
function Event({ S, s, long = 0, clash, style, lifted, ghost, away }: EventProps) {
  const { start, end, date } = lifted ?? s, tight = long > 0 && long < 75, moved = lifted && !ghost && lifted.way === 'move';
  const time = !start ? 'Any time' : end && (!tight || lifted) ? hours(start, end) : clock(start);
  return <button type="button" className={['ev', tight && 'tight', lifted && 'lift', clash && 'clash', away && 'away'].filter(Boolean).join(' ')} data-key={ghost ? undefined : `e-${s.id}`} data-stop={ghost ? undefined : s.id} title={clash ? 'Overlaps another activity' : undefined}
    onClick={() => openForm({ kind: 'stop', item: s })} style={vars({ c: dayColor(S, date) }, { ...style, ...(moved ? { transform: `translate(${lifted.x}px,${lifted.y}px) scale(1.03)` } : {}) })}>
    <strong>{s.title}</strong>{(long > 0 || lifted) && <small>{time}</small>}{long >= 105 && s.place && <small className="at">{s.place}</small>}{long > 0 && !ghost && <i className="pull" aria-hidden />}</button>;
}

function Months({ S }: { S: OpenTrip }) {
  const ds = days(S);
  return [...new Set(ds.map(d => d.slice(0, 7)))].map(ym => <section key={ym} data-key={`m-${ym}`} className="big"><h3>{monthName(ym)}</h3>
    <MonthGrid ym={ym} day={d => {
      if (!ds.includes(d)) return { disabled: true };
      const list = dayStops(S.stops, d);
      return { className: 'in', style: vars({ c: dayColor(S, d) }), onClick: () => goDay(d), extra: <span className="evs">{list.slice(0, 3).map(s => <i key={s.id}>{s.title}</i>)}{list.length > 3 && <u>+{list.length - 3} more</u>}</span> };
    }} /></section>);
}
