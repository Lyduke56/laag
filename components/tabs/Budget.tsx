import { newExpense, openForm } from '@/lib/actions';
import { short } from '@/lib/dates';
import { budget, cash } from '@/lib/money';
import { CATS } from '@/lib/plan';
import { personName } from '@/lib/selectors';
import { plural } from '@/lib/text';
import type { Category, OpenTrip } from '@/lib/types';
import { Avatar, CATEGORY_ICON, Icon, Sticker } from '../art';
import { Arc, Bar, Figure } from '../Tally';
import type { TabProps } from '../Sheet';

type Sums = ReturnType<typeof budget>;

export function Budget({ S }: TabProps) {
  const sums = budget(S.trip, S.stops, S.expenses);
  return <><div className="cols"><Overall S={S} sums={sums} /><Categories sums={sums} /></div><Expenses S={S} /></>;
}
function Overall({ S, sums: b }: { S: OpenTrip; sums: Sums }) {
  const need = b.spent + b.upcoming, whole = Math.max(b.total, need) || 1, over = b.total > 0 && b.left < 0, spent = b.spent / whole * 100;
  return <section data-key="b1">
    <div className={`ring${over ? ' over' : ''}`}>
      <svg viewBox="0 0 120 120" role="img" aria-label={`Spent ${cash(b.spent)}, planned ${cash(b.upcoming)}, budget ${cash(b.total)}`}><g fill="none" strokeWidth="5" transform="rotate(-90 60 60)"><circle cx="60" cy="60" r="52" className="r0" /><Arc id="planned" className="r2" length={b.upcoming / whole * 100} offset={spent} /><Arc id="spent" className="r1" length={spent} offset={0} /></g></svg>
      <div>{b.total ? <><Figure id="left" value={Math.abs(b.left)} /><small>{over ? 'over budget' : 'left to plan'}</small></> : <><Figure id="left" value={need} /><small>expected cost</small></>}</div>
    </div>
    <dl className="keys"><div><dt><i className="k1" />Spent</dt><dd><Figure id="spent-sum" value={b.spent} /></dd></div><div><dt><i className="k2" />Planned</dt><dd><Figure id="planned-sum" value={b.upcoming} /></dd></div>{S.people.length > 0 && <div><dt>Each person</dt><dd><Figure id="each" value={Math.round(need / S.people.length)} /></dd></div>}</dl>
    {!b.total && <button type="button" className="small" onClick={() => openForm({ kind: 'trip', item: S.trip })}>Set a group budget</button>}
  </section>;
}
function Categories({ sums }: { sums: Sums }) {
  const cats = (Object.entries(sums.cats) as [Category, { spent: number; upcoming: number }][]).map(([k, v]) => ({ k, ...v, all: v.spent + v.upcoming })).filter(c => c.all).sort((a, b) => b.all - a.all), top = Math.max(1, ...cats.map(c => c.all));
  return <section data-key="b2"><h3>Where it goes</h3>{cats.length ? <div className="cats">{cats.map(c => <div key={c.k}><span className="tile"><Icon name={CATEGORY_ICON[c.k]} size={18} /></span><div><p><b>{CATS[c.k]}</b><span>{cash(c.all)}</span></p><div className="track"><Bar id={`spent-${c.k}`} className="k1" percent={c.spent / top * 100} /><Bar id={`planned-${c.k}`} className="k2" percent={c.upcoming / top * 100} /></div></div></div>)}</div>
    : <p className="quiet">Add a cost to an activity, or log an expense, to see the breakdown.</p>}</section>;
}
function Expenses({ S }: { S: OpenTrip }) {
  const log = S.expenses.filter(e => !e.transfer).sort((a, b) => b.date.localeCompare(a.date));
  return <section data-key="b3" className="sect"><div className="bar"><h3>Expenses</h3><button type="button" className="small" onClick={() => newExpense()}><Icon name="plus" size={17} />Log expense</button></div>
    {log.length ? <ul className="rows">{log.map(e => <li key={e.id} data-key={`x-${e.id}`}><button type="button" onClick={() => openForm({ kind: 'expense', item: e })}><Avatar S={S} id={e.payer} /><span className="txt"><strong>{e.title}</strong><small>{personName(S, e.payer)} paid{e.date && ` on ${short(e.date)}`}, split {plural(e.split.length, 'way')}</small></span><span className="amt">{cash(e.amount)}</span></button></li>)}</ul>
      : <div className="nothing"><Sticker name="pig" size={96} /><p>Nothing logged yet. Log what someone paid and the split is worked out for you.</p></div>}</section>;
}
