import { useRef } from 'react';
import { useCalendarDrag, type Lifted } from '@/hooks/useCalendarDrag';
import { goDay, newStop, openForm, setCalendar } from '@/lib/actions';
import { clock, monthName, toClock, today, weekday } from '@/lib/dates';
import { dayStops, hourRange, lanes } from '@/lib/plan';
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
  return <>
    <p className="hint" data-key="hint">Drag an activity to move it. Tap an empty slot to add one.</p>
    <div className="grid" data-key="grid" ref={grid} tabIndex={0} role="region" aria-label="Schedule by day and hour" style={vars({ n: ds.length })}>
      <div className="gh hr" />{ds.map(d => <button type="button" className="gh" key={d} style={vars({ c: dayColor(S, d) })} onClick={() => goDay(d)}><small>{weekday(d)}</small><b>{+d.slice(8)}</b></button>)}
      <div className="any hr">Any time</div>{ds.map(d => <div className="any" key={d}>{dayStops(S.stops, d).filter(s => !s.start).map(s => <Event key={s.id} S={S} s={s} />)}</div>)}
      <div className="hr hrs">{Array.from({ length: last - first }, (_, i) => <span key={i}>{(first + i) % 12 || 12} {(first + i) % 24 < 12 ? 'AM' : 'PM'}</span>)}</div>
      {ds.map(d => <div className="col" key={d} data-col={d} style={{ height: (last - first) * HOUR }} onClick={e => addAt(e, d)}>
        {d === today() && nowTop > 0 && <i className="nowline" style={{ top: nowTop }} />}
        {lanes(dayStops(S.stops, d), 52).map(({ s, a, b, lane, of }) => <Event key={s.id} S={S} s={s} tight={b - a < 75} lifted={lifted?.id === s.id ? lifted : undefined}
          style={{ top: (a - first * 60) * px, height: (Math.min(b, last * 60) - a) * px - 2, left: `${lane / of * 100}%`, width: `calc(${100 / of}% - 3px)` }} />)}
      </div>)}
    </div>
  </>;
}
function Event({ S, s, tight, style, lifted }: { S: OpenTrip; s: Stop; tight?: boolean; style?: React.CSSProperties; lifted?: Lifted }) {
  const start = lifted?.start ?? s.start;
  return <button type="button" className={`ev${tight ? ' tight' : ''}${lifted ? ' lift' : ''}`} data-key={`e-${s.id}`} data-stop={s.id} onClick={() => openForm({ kind: 'stop', item: s })}
    style={vars({ c: dayColor(S, lifted?.date ?? s.date) }, { ...style, ...(lifted ? { transform: `translate(${lifted.x}px,${lifted.y}px) scale(1.03)` } : {}) })}><strong>{s.title}</strong><small>{start ? clock(start) : 'Any time'}</small></button>;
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
