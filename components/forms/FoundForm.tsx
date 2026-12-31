import { useState } from 'react';
import { cleaned, newId, remove, setStay } from '@/lib/actions';
import { cash } from '@/lib/money';
import { hasPin } from '@/lib/places';
import { current, usePlanner } from '@/lib/planner';
import { stayQuery } from '@/lib/selectors';
import { areaRate } from '@/lib/stays';
import { SIZES } from '@/lib/stays-data';
import type { Stay, StayKind } from '@/lib/types';
import { amountText, Chips, Field, PesoField } from './fields';
import { FormShell, type Outcome } from './FormShell';
import { PlaceField, pinnedFrom } from './PlaceField';

const KINDS: { value: StayKind; label: string }[] = [{ value: 'tower', label: 'City condo' }, { value: 'beach', label: 'By the sea' }, { value: 'house', label: 'Apartment or house' }];

/** A place to stay that someone saw elsewhere. */
export function FoundForm({ item }: { item: Partial<Stay> }) {
  const S = usePlanner(s => s.S)!, store = usePlanner(s => s.store)!, old = S.stays.find(s => s.id === item.id), [q] = useState(() => { const { S, ui } = current(); return stayQuery(S, ui.stay); });
  const [name, setName] = useState(item.name ?? ''), [url, setUrl] = useState(item.url ?? ''), [price, setPrice] = useState(amountText(item.price)), [kind, setKind] = useState<StayKind>(item.kind ?? 'house'), [spot, setSpot] = useState(() => pinnedFrom(item));
  const usual = areaRate(hasPin(spot) ? spot : q, q.size);
  const save = (): Outcome => {
    const s = cleaned('stays', { ...item, id: item.id ?? newId(), name: name.trim(), url: url.trim(), price, place: spot.place.trim(), lat: spot.lat, lng: spot.lng, km: spot.km, kind });
    return { write: () => store.put('stays', s), done: () => { setStay({ kind: 'saved' }); usePlanner.setState(p => ({ ui: { ...p.ui, tab: 'stays' } })); } };
  };
  return <FormShell title={item.id ? 'Edit place' : 'Add a place you found'} submit={item.id ? 'Save changes' : 'Save for the group'} save={save} remove={old && { label: 'Delete place', run: () => void remove('stays', old, old.name) }}>
    <p className="under">Saw something on Airbnb, Facebook or Booking.com? Add it so the group can compare and vote.</p>
    <Field id="y-name" label="Name" value={name} onChange={setName} maxLength={120} required placeholder="Beach studio near Alona" />
    <Field id="y-url" label="Link" type="url" value={url} onChange={setUrl} maxLength={1000} placeholder="https://" />
    <PesoField id="y-price" label="Price for one night, if you know it" value={price} onChange={setPrice} />
    <p className="under" id="y-usual">{!price && `Left blank, it counts as ${cash(usual.lo)} to ${cash(usual.hi)}, the usual price for a ${SIZES[q.size][0].toLowerCase()} around ${usual.name}.`}</p>
    <Chips name="kind" legend="Looks like" options={KINDS} value={kind} onChange={setKind} />
    <PlaceField prefix="y" label="Where is it?" placeholder="Behind the market, 5 min from Alona Beach" value={spot} onChange={setSpot} near={q} about={name.trim()} />
  </FormShell>;
}
