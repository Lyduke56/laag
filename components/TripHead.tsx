import { go, goDay, openForm } from '@/lib/actions';
import { long, today, weekday, when } from '@/lib/dates';
import { dayColor, days } from '@/lib/selectors';
import { plural } from '@/lib/text';
import { Avatar, Icon, vars } from './art';
import type { TabProps } from './Sheet';

export function TripHead({ S, ui }: TabProps) {
  const { trip, people } = S, [range, left] = when(trip), n = people.length;
  return <>
    <div className="top">
      <div><h1>{trip.name}</h1><p>{range}{!(ui.tab === 'plan' && ui.day === 'all') && <span className="left">{left}</span>}</p></div>
      <button type="button" className="avs" aria-label={n ? `See the group: ${plural(n, 'person', 'people')}` : 'Add people'} onClick={() => go('group')}>
        {people.slice(0, n > 3 ? 2 : 3).map(p => <Avatar key={p.id} S={S} id={p.id} />)}{n > 3 && <span className="av rest">+{n - 2}</span>}{!n && <Icon name="users" />}
      </button>
      <button type="button" className="round" aria-label="Trip settings" onClick={() => openForm({ kind: 'settings' })}><Icon name="settings-2" /></button>
    </div>
    {ui.tab === 'plan' && <DayStrip S={S} ui={ui} />}
  </>;
}
function DayStrip({ S, ui }: TabProps) {
  return <div className="strip" role="group" aria-label="Days">
    <button type="button" className="all" aria-pressed={ui.day === 'all'} onClick={() => goDay('all')}>All<br />days</button>
    {days(S).map(d => {
      const n = S.stops.filter(s => s.date === d).length;
      return <button type="button" key={d} style={vars({ c: dayColor(S, d) })} aria-pressed={ui.day === d} className={d === today() ? 'now' : ''} aria-label={`${long(d)}, ${plural(n, 'activity', 'activities')}`} onClick={() => goDay(d)}>
        <small>{weekday(d)}</small><b>{+d.slice(8)}</b><i style={{ width: Math.min(n, 5) * 5 }} />
      </button>;
    })}
  </div>;
}
