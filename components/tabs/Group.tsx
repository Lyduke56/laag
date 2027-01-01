import { openForm, payBack, undoPayBack } from '@/lib/actions';
import { short } from '@/lib/dates';
import { balances, cash, settle } from '@/lib/money';
import { personName } from '@/lib/selectors';
import type { OpenTrip } from '@/lib/types';
import { canShare } from '@/lib/store/supabase';
import { Avatar, Icon, Sticker } from '../art';
import { Bar } from '../Tally';
import type { TabProps } from '../Sheet';

export function Group({ S }: TabProps) {
  const bal = balances(S.people, S.expenses);
  return <><People S={S} bal={bal} /><SettleUp S={S} bal={bal} /></>;
}
type Props = { S: OpenTrip; bal: Record<string, number> };
function People({ S, bal }: Props) {
  const max = Math.max(1, ...Object.values(bal).map(Math.abs));
  return <section data-key="g1"><div className="bar"><h2>The group</h2>{canShare && <button type="button" className="small" onClick={() => openForm({ kind: 'invite' })}><Icon name="users" size={17} />Invite</button>}<button type="button" className="small" aria-label="Add person" onClick={() => openForm({ kind: 'person', item: {} })}><Icon name="plus" size={17} />Add</button></div>
    {S.people.length ? <ul className="rows people">{S.people.map(p => { const v = bal[p.id]; return <li key={p.id} data-key={`p-${p.id}`}><button type="button" onClick={() => openForm({ kind: 'person', item: p })}><Avatar S={S} id={p.id} className="big" /><span className="txt"><strong>{p.name}</strong>{S.expenses.length > 0 && <span className="bal" aria-hidden><Bar id={`bal-${p.id}`} className={v < 0 ? 'neg' : 'pos'} percent={Math.abs(v) / max * 50} /></span>}</span><span className="amt"><small>{v > 0 ? 'gets back' : v < 0 ? 'owes' : S.expenses.length ? 'settled up' : ''}</small>{v ? cash(Math.abs(v) / 100) : ''}</span></button></li>; })}</ul>
      : <div className="nothing"><Sticker name="jeep" size={96} /><p>Add everyone who is coming. Costs are split between them.</p></div>}</section>;
}
function SettleUp({ S, bal }: Props) {
  const due = settle(bal), back = S.expenses.filter(e => e.transfer), name = (id: string) => personName(S, id);
  return <section data-key="g2" className="sect"><h3>Settle up</h3>
    {due.length ? <ul className="rows">{due.map(p => <li className="settle" key={p.from + p.to} data-key={`t-${p.from}${p.to}`}><Avatar S={S} id={p.from} /><Icon name="arrow-right" size={17} /><Avatar S={S} id={p.to} /><span className="txt"><strong>{name(p.from)} pays {name(p.to)}</strong><small>{cash(p.amount)}</small></span><button type="button" className="small" onClick={() => payBack(p)}><Icon name="check" size={17} />Paid</button></li>)}</ul>
      : <p className="quiet">{S.expenses.length ? 'Everyone is settled up.' : 'Once expenses are logged, the fewest payments to even things out show here.'}</p>}
    {back.length > 0 && <><h3 className="sub">Paid back</h3><ul className="rows">{back.map(e => <li className="settle" key={e.id} data-key={`k-${e.id}`}><Avatar S={S} id={e.payer} /><Icon name="arrow-right" size={17} /><Avatar S={S} id={e.split[0]} /><span className="txt"><strong>{name(e.payer)} paid {name(e.split[0])}</strong><small>{cash(e.amount)}{e.date && `, ${short(e.date)}`}</small></span><button type="button" className="small" onClick={() => undoPayBack(e.id)}>Undo</button></li>)}</ul></>}
  </section>;
}
