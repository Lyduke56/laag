import type { InputHTMLAttributes, ReactNode } from 'react';
import { short, weekday } from '@/lib/dates';
import { CATS } from '@/lib/plan';
import { dayColor, personColor } from '@/lib/selectors';
import { initials } from '@/lib/text';
import type { Category, Person, TripState } from '@/lib/types';
import { CATEGORY_ICON, Icon, vars } from '../art';

type Input = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'id'> & { id: string; value: string; onChange: (v: string) => void };
type Labelled = Input & { label: string };

export function Field({ id, label, onChange, ...rest }: Labelled) {
  return <label className="f" htmlFor={id}><span>{label}</span><input id={id} onChange={e => onChange(e.target.value)} {...rest} /></label>;
}
export function PesoField({ id, label, onChange, ...rest }: Labelled) {
  return <label className="f" htmlFor={id}><span>{label}</span><span className="peso"><i>₱</i><input id={id} type="number" min="0" step="0.01" inputMode="decimal" placeholder="0" onChange={e => onChange(e.target.value)} {...rest} /></span></label>;
}
export function NotesField({ id, value, onChange, maxLength, placeholder }: Input) {
  return <label className="f" htmlFor={id}><span>Notes</span><textarea id={id} value={value} maxLength={maxLength} placeholder={placeholder} onChange={e => onChange(e.target.value)} /></label>;
}
export function Toggle({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="switch"><span>{label}</span><input type="checkbox" role="switch" id={id} checked={checked} onChange={e => onChange(e.target.checked)} /></label>;
}

type Choice<T> = { value: T; label: ReactNode; color?: string };
type Choices<T> = { name: string; legend: string; options: Choice<T>[]; value: T; onChange: (v: T) => void; className?: string; chip?: string; id?: (v: T) => string };
/** One answer from a row of chips. */
export function Chips<T extends string | number>({ name, legend, options, value, onChange, className = '', chip = '', id = v => `${name}-${v}` }: Choices<T>) {
  return <fieldset className="f"><legend>{legend}</legend><div className={`chips ${className}`}>{options.map(o => <label className={`chip ${chip}`} key={o.value} style={o.color ? vars({ c: o.color }) : undefined}>
    <input type="radio" name={name} id={id(o.value)} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} onClick={() => onChange(o.value)} /><span>{o.label}</span></label>)}</div></fieldset>;
}
export function CategoryChips({ value, onChange }: { value: Category; onChange: (v: Category) => void }) {
  return <Chips name="cat" legend="Type" id={v => `c-${v}`} value={value} onChange={onChange} options={(Object.entries(CATS) as [Category, string][]).map(([k, n]) => ({ value: k, label: <><Icon name={CATEGORY_ICON[k]} size={17} />{n}</> }))} />;
}
export function DayChips({ S, name, legend, days, value, onChange }: { S: TripState; name: string; legend: string; days: string[]; value: string; onChange: (d: string) => void }) {
  return <Chips name={name} legend={legend} className="dates" value={value} onChange={onChange} options={days.map(d => ({ value: d, color: dayColor(S, d), label: <><small>{weekday(d)}</small><b>{short(d)}</b></> }))} />;
}
export const personLabel = (p: Person) => <><i>{initials(p.name)}</i>{p.name}</>;
export function PeopleChecks({ S, value, onChange, children }: { S: TripState; value: string[]; onChange: (ids: string[]) => void; children?: ReactNode }) {
  return <fieldset className="f"><legend>Split between</legend><div className="chips">{S.people.map(p => <label className="chip who" key={p.id} style={vars({ c: personColor(S, p.id) })}><input type="checkbox" name="split" id={`e-split-${p.id}`} checked={value.includes(p.id)} onChange={e => onChange(e.target.checked ? [...value, p.id] : value.filter(x => x !== p.id))} /><span>{personLabel(p)}</span></label>)}</div>{children}</fieldset>;
}
export function Stepper({ id, label, value, min, max, onChange }: { id: string; label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const to = (n: number) => onChange(Math.max(min, Math.min(max, n)));
  return <div className="step"><label htmlFor={id}>{label}</label><button type="button" className="round" aria-label="Fewer" onClick={() => to(value - 1)}><Icon name="minus" size={18} /></button>
    <input id={id} type="number" inputMode="numeric" min={min} max={max} value={value || ''} required onChange={e => onChange(+e.target.value)} />
    <button type="button" className="round" aria-label="More" onClick={() => to(value + 1)}><Icon name="plus" size={18} /></button></div>;
}
/** The value of a peso or number field from what is stored: nothing rather than 0. */
export const amountText = (n?: number) => n ? String(n) : '';
