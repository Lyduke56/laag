import { useState } from 'react';
import { cleaned, newId, remove } from '@/lib/actions';
import { short, today } from '@/lib/dates';
import { cash } from '@/lib/money';
import { byTime } from '@/lib/plan';
import { usePlanner } from '@/lib/planner';
import { personColor } from '@/lib/selectors';
import type { Category, Expense } from '@/lib/types';
import { amountText, CategoryChips, Chips, Field, PeopleChecks, personLabel, Toggle } from './fields';
import { FormShell, type Outcome } from './FormShell';

export function ExpenseForm({ item }: { item: Partial<Expense> }) {
  const S = usePlanner(s => s.S)!, store = usePlanner(s => s.store)!, old = S.expenses.find(e => e.id === item.id);
  const [amount, setAmount] = useState(amountText(item.amount)), [title, setTitle] = useState(item.title ?? ''), [payer, setPayer] = useState(item.payer ?? ''), [split, setSplit] = useState(item.split ?? S.people.map(p => p.id));
  const [cat, setCat] = useState<Category>(item.cat ?? 'other'), [date, setDate] = useState(item.date || today()), [stopId, setStopId] = useState(S.stops.some(s => s.id === item.stopId) ? item.stopId! : ''), [partial, setPartial] = useState(!!item.partial);
  const among = split.filter(id => S.people.some(p => p.id === id));
  const save = (): Outcome => {
    if (!among.length) return { problem: 'Pick at least one person to split this between.' };
    const e = cleaned('expenses', { id: item.id ?? newId(), title: title.trim(), amount, date, payer, cat, split: S.people.map(p => p.id).filter(id => among.includes(id)), stopId, partial: !!stopId && partial });
    return { write: () => store.put('expenses', e) };
  };
  return <FormShell title={item.id ? 'Edit expense' : 'New expense'} submit={item.id ? 'Save changes' : 'Log expense'} save={save} remove={old && { label: 'Delete expense', run: () => void remove('expenses', old, old.title) }}>
    <label className="amount" htmlFor="e-amount"><span className="sr">Amount in pesos</span><i>₱</i><input id="e-amount" value={amount} onChange={e => setAmount(e.target.value)} type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0" required /></label>
    <Field id="e-title" label="What was it for?" value={title} onChange={setTitle} maxLength={120} required placeholder="Ferry tickets" />
    <Chips name="payer" legend="Who paid" chip="who" id={v => `e-by-${v}`} value={payer} onChange={setPayer} options={S.people.map(p => ({ value: p.id, color: personColor(S, p.id), label: personLabel(p) }))} />
    <PeopleChecks S={S} value={split} onChange={setSplit}><p className="under" id="e-each">{!among.length ? 'Pick at least one person' : +amount > 0 && `${cash(Math.round(+amount / among.length * 100) / 100)} each`}</p></PeopleChecks>
    <CategoryChips value={cat} onChange={setCat} />
    <Field id="e-date" label="Date paid" type="date" value={date} onChange={setDate} required />
    <label className="f" htmlFor="e-stop"><span>For a planned activity</span><select id="e-stop" value={stopId} onChange={e => setStopId(e.target.value)}><option value="">None</option>{[...S.stops].sort(byTime).map(s => <option key={s.id} value={s.id}>{s.title}, {short(s.date)}</option>)}</select></label>
    <div id="partwrap" hidden={!stopId}><Toggle id="e-partial" label="This is only part of its cost" checked={partial} onChange={setPartial} /></div>
  </FormShell>;
}
