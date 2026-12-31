import { addDays } from './dates';
import { hasPin } from './places';
import { byTime } from './plan';
import type { Stop, Trip } from './types';

const text = (v: string) => (v || '').replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
const at = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;
/** Lines may hold 75 bytes; longer ones continue after a space. */
function wrap(line: string) {
  const enc = new TextEncoder(); let out = '', n = 0;
  for (const ch of line) { const w = enc.encode(ch).length; if (n + w > 73) { out += '\r\n '; n = 1; } out += ch; n += w; }
  return out;
}

/** The plan as an iCalendar file. */
export function toICS(trip: Pick<Trip, 'name'>, stops: Stop[]) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Group trip planner//EN', `X-WR-CALNAME:${text(trip.name)}`];
  for (const s of [...stops].sort(byTime)) {
    out.push('BEGIN:VEVENT', `UID:${s.id}@group-trip-planner`, `DTSTAMP:${stamp}`);
    if (s.start) {
      out.push(`DTSTART:${at(s.date, s.start)}`);
      if (s.end) out.push(`DTEND:${at(s.end <= s.start ? addDays(s.date, 1) : s.date, s.end)}`);
    } else out.push(`DTSTART;VALUE=DATE:${s.date.replace(/-/g, '')}`);
    out.push(`SUMMARY:${text(s.title)}`);
    if (s.place) out.push(`LOCATION:${text(s.place)}`);
    if (hasPin(s)) out.push(`GEO:${s.lat};${s.lng}`);
    if (s.notes) out.push(`DESCRIPTION:${text(s.notes)}`);
    out.push('END:VEVENT');
  }
  return [...out, 'END:VCALENDAR', ''].map(wrap).join('\r\n');
}
