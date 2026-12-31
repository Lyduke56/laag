import { isCategory } from './plan';
import type { Category, Expense, Person, Stay, Stop, Trip } from './types';

export const cash = (n: number) => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(n);
// Sums are done in whole centavos.
const cents = (n: unknown) => Math.round((Number(n) || 0) * 100);

/** Planned cost still to pay: nothing once a full expense is logged, the remainder after part payments. */
export function toPay(stop: Pick<Stop, 'id' | 'cost'>, expenses: Pick<Expense, 'stopId' | 'partial' | 'amount'>[]) {
  const mine = expenses.filter(e => e.stopId === stop.id);
  if (mine.some(e => !e.partial)) return 0;
  return Math.max(0, cents(stop.cost) - mine.reduce((n, e) => n + cents(e.amount), 0)) / 100;
}

type Spend = { spent: number; upcoming: number };
/** Spent = logged expenses. Upcoming = what the planned stops still need. */
export function budget(trip: Pick<Trip, 'budget'> | null, stops: Pick<Stop, 'id' | 'cost' | 'cat'>[], expenses: Pick<Expense, 'stopId' | 'partial' | 'amount' | 'cat' | 'transfer'>[]) {
  const cats: Partial<Record<Category, Spend>> = {};
  const at = (k: string) => cats[isCategory(k) ? k : 'other'] ??= { spent: 0, upcoming: 0 };
  expenses.filter(e => !e.transfer).forEach(e => { at(e.cat).spent += cents(e.amount); });
  stops.forEach(s => { const due = cents(toPay(s, expenses)); if (due) at(s.cat).upcoming += due; });
  let spent = 0, upcoming = 0;
  for (const c of Object.values(cats)) { spent += c.spent; upcoming += c.upcoming; c.spent /= 100; c.upcoming /= 100; }
  return { total: trip?.budget || 0, spent: spent / 100, upcoming: upcoming / 100, left: (cents(trip?.budget) - spent - upcoming) / 100, cats };
}

/** Votes on a place from people still in the group. Removing someone leaves their id behind in `votes`. */
export const likes = (stay: Pick<Stay, 'votes'>, people: Pick<Person, 'id'>[]) => stay.votes.filter(id => people.some(p => p.id === id));

/** Balance per person in centavos: positive is owed money. Leftover centavos go to the first people in the split. */
export function balances(people: Pick<Person, 'id'>[], expenses: Pick<Expense, 'amount' | 'payer' | 'split'>[]) {
  const bal: Record<string, number> = Object.fromEntries(people.map(p => [p.id, 0]));
  for (const e of expenses) {
    const split = (e.split || []).filter(id => id in bal);
    if (!(e.payer in bal) || !split.length) continue;
    const c = cents(e.amount), each = Math.floor(c / split.length), rest = c - each * split.length;
    bal[e.payer] += c;
    split.forEach((id, i) => { bal[id] -= each + (i < rest ? 1 : 0); });
  }
  return bal;
}
export type Payment = { from: string; to: string; amount: number };
/** Greedy settle-up: at most people − 1 payments. */
export function settle(bal: Record<string, number>): Payment[] {
  const owe: { id: string; v: number }[] = [], due: typeof owe = [], out: Payment[] = [];
  for (const [id, v] of Object.entries(bal)) if (v) (v < 0 ? owe : due).push({ id, v: Math.abs(v) });
  owe.sort((a, b) => b.v - a.v); due.sort((a, b) => b.v - a.v);
  for (let i = 0, j = 0; i < owe.length && j < due.length;) {
    const v = Math.min(owe[i].v, due[j].v);
    out.push({ from: owe[i].id, to: due[j].id, amount: v / 100 });
    if (!(owe[i].v -= v)) i++;
    if (!(due[j].v -= v)) j++;
  }
  return out;
}
