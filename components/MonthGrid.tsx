import type { ButtonHTMLAttributes, CSSProperties } from 'react';
import { iso, long } from '@/lib/dates';

type Day = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { style?: CSSProperties; extra?: React.ReactNode };
/** One month as buttons. `day` returns what is particular to each date. */
export function MonthGrid({ ym, day }: { ym: string; day: (date: string) => Day }) {
  const [y, m] = ym.split('-').map(Number), blanks = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate();
  return <div className="mon">
    {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} aria-hidden>{d}</span>)}
    {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
    {Array.from({ length: last }, (_, i) => { const d = iso(new Date(y, m - 1, i + 1)), { extra, ...props } = day(d); return <button type="button" key={d} {...props} aria-label={long(d)}><b>{i + 1}</b>{extra}</button>; })}
  </div>;
}
