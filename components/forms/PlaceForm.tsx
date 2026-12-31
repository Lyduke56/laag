import { useState } from 'react';
import { cleaned, newId, notify, remove, setSnap } from '@/lib/actions';
import { hasPin } from '@/lib/places';
import { mapHandle, usePlanner } from '@/lib/planner';
import type { Spot } from '@/lib/types';
import { Field, NotesField } from './fields';
import { FormShell, type Outcome } from './FormShell';
import { PlaceField, pinnedFrom } from './PlaceField';

/** Somewhere that is not on the map, described in words. */
export function PlaceForm({ item }: { item: Partial<Spot> }) {
  const S = usePlanner(s => s.S)!, store = usePlanner(s => s.store)!, old = S.spots.find(s => s.id === item.id);
  const [name, setName] = useState(item.name ?? ''), [notes, setNotes] = useState(item.notes ?? ''), [spot, setSpot] = useState(() => pinnedFrom({ ...item, src: item.url })), [near] = useState(() => [...S.stops].reverse().find(hasPin) ?? S.trip);
  const save = (): Outcome => {
    if (!hasPin(spot)) return { problem: spot.place.trim() ? 'Mention a landmark or barangay nearby, or tap the map.' : 'Say roughly where it is, or tap the map.', at: 'l-place' };
    const s = cleaned('spots', { id: item.id ?? newId(), name: name.trim(), place: spot.place.trim(), lat: spot.lat, lng: spot.lng, km: spot.km, url: spot.src, notes: notes.trim() });
    return { write: () => store.put('spots', s), done: () => { const { snap, ui } = usePlanner.getState(); if (snap === 'full' && ui.tab === 'plan') setSnap('half'); mapHandle.current?.focus(s); notify(old ? `Saved ${s.name}` : `Added ${s.name} to the map`); } };
  };
  return <FormShell title={item.id ? 'Edit location' : 'Add a location'} submit={item.id ? 'Save changes' : 'Save location'} save={save} remove={old && { label: 'Delete location', run: () => void remove('spots', old, old.name) }}>
    {!item.id && <p className="under">For a place that is not on the map: a relative&apos;s house, a small resort, a carinderia. Say what you know and its position is estimated.</p>}
    <Field id="l-name" label="What is it called?" value={name} onChange={setName} maxLength={120} required placeholder="Tita Baby's beach house" />
    <PlaceField prefix="l" label="Where is it, roughly?" placeholder="Near Alona Beach, Tawala, Panglao" value={spot} onChange={setSpot} near={near} about={name.trim()} nameOf={p => p.area || p.name} />
    <NotesField id="l-notes" value={notes} onChange={setNotes} maxLength={1000} placeholder="Gate color, who to call" />
  </FormShell>;
}
