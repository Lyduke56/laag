import { useRef, useState } from 'react';
import { closeForm, downloadBackup, downloadCalendar, openForm, restore } from '@/lib/actions';
import { usePlanner } from '@/lib/planner';
import { attempt } from '@/lib/actions';
import { endTrip, knownTrips, openLocal, openTrip } from '@/lib/session';
import { localTripName } from '@/lib/store/local';
import { canShare } from '@/lib/store/supabase';
import { Icon } from '../art';
import { DialogTop, ErrorLine } from './FormShell';

export function SettingsForm() {
  const trip = usePlanner(s => s.S?.trip), invite = usePlanner(s => s.store)?.invite, file = useRef<HTMLInputElement>(null), [error, setError] = useState(''), mine = invite && localTripName();
  return <form noValidate onSubmit={e => e.preventDefault()}><DialogTop title="Trip settings" />
    <div className="menu">
      <button type="button" onClick={() => { if (trip) openForm({ kind: 'trip', item: trip }); }}><Icon name="pencil" />Name, dates and budget</button>
      {canShare && <button type="button" onClick={() => openForm({ kind: 'invite' })}><Icon name="users" />Invite the group</button>}
      <button type="button" onClick={downloadCalendar}><Icon name="calendar-days" />Download for a calendar app</button>
      <button type="button" onClick={downloadBackup}><Icon name="download" />Download a backup</button>
      <button type="button" onClick={() => file.current?.click()}><Icon name="upload" />Restore a backup</button>
      {canShare && knownTrips().filter(t => t.token !== invite).map(t => <button type="button" key={t.token} onClick={() => openTrip(t.token)}><Icon name="map" />Open {t.name}</button>)}
      {mine && <button type="button" onClick={() => { closeForm(true); openLocal(); }}><Icon name="map" />Open {mine}, kept in this browser</button>}
      <button type="button" className="danger" onClick={endTrip}><Icon name="trash-2" />{invite ? 'Leave this trip' : 'Delete this trip'}</button>
    </div>
    <input type="file" id="file" ref={file} accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f && !await restore(f)) setError('That file is not a trip backup. Choose a .json file downloaded from this planner.'); }} />
    <ErrorLine>{error}</ErrorLine>
  </form>;
}
export function ConfirmForm({ title, text, yes, run }: { title: string; text: string; yes: string; run: () => Promise<void> }) {
  return <form noValidate onSubmit={async e => { e.preventDefault(); if (await attempt(run)) closeForm(); }}><DialogTop title={title} /><p>{text}</p>
    <footer><button type="button" onClick={() => closeForm()}>Cancel</button><button className="go">{yes}</button></footer></form>;
}
