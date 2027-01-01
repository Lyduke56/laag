import { useLayoutEffect, useRef } from 'react';
import { closeForm } from '@/lib/actions';
import { usePlanner, type Form } from '@/lib/planner';
import { Toast } from '../Toast';
import { ConfirmForm, SettingsForm } from './menus';
import { ExpenseForm } from './ExpenseForm';
import { FoundForm } from './FoundForm';
import { HomeCard, SpotCard } from './cards';
import { InviteForm } from './InviteForm';
import { PersonForm } from './PersonForm';
import { PlaceForm } from './PlaceForm';
import { StopForm } from './StopForm';
import { TripForm } from './TripForm';
import { WhereForm } from './WhereForm';

function Content({ form }: { form: Form }) {
  switch (form.kind) {
    case 'trip': return <TripForm item={form.item} />;
    case 'stop': return <StopForm item={form.item} guess={form.guess} />;
    case 'expense': return <ExpenseForm item={form.item} />;
    case 'person': return <PersonForm item={form.item} />;
    case 'found': return <FoundForm item={form.item} />;
    case 'place': return <PlaceForm item={form.item} />;
    case 'where': return <WhereForm />;
    case 'home': return <HomeCard id={form.id} />;
    case 'spot': return <SpotCard place={form.place} spot={form.spot} />;
    case 'invite': return <InviteForm />;
    case 'settings': return <SettingsForm />;
    case 'confirm': return <ConfirmForm {...form} />;
  }
}
/** Dialogs with nothing to lose close when the backdrop is tapped. */
const LIGHT: Form['kind'][] = ['settings', 'invite', 'confirm', 'home', 'spot'];

export function Dialog() {
  const form = usePlanner(s => s.form), closing = usePlanner(s => s.closing), ownToast = usePlanner(s => !!s.toast?.inDialog), ref = useRef<HTMLDialogElement>(null), key = form?.key;
  useLayoutEffect(() => {
    const d = ref.current!;
    if (!key) { if (d.open) d.close(); return; }
    if (!d.open) d.showModal();
    d.scrollTop = 0; d.querySelector('.dates :checked')?.closest('label')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    // On a phone, focusing a field would open the keyboard before the form can be read.
    if (matchMedia('(pointer:fine)').matches) d.querySelector<HTMLElement>('input:not([type=hidden]),.go')?.focus();
    else { const title = d.querySelector<HTMLElement>('#dlgtitle'); title?.setAttribute('tabindex', '-1'); title?.focus(); }
  }, [key]);
  return <dialog id="dlg" ref={ref} aria-labelledby="dlgtitle" className={closing ? 'bye' : undefined}
    onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); closeForm(); } }} onClose={e => { if (e.target === e.currentTarget) closeForm(true); }}
    onClick={e => { if (e.target === e.currentTarget && form && LIGHT.includes(form.kind)) closeForm(); }}>
    {form && <Content key={form.key} form={form} />}
    {form && !closing && ownToast && <Toast />}
  </dialog>;
}
