import { useState } from 'react';
import { cleaned, newId, remove } from '@/lib/actions';
import { usePlanner } from '@/lib/planner';
import type { Person } from '@/lib/types';
import { Field } from './fields';
import { FormShell } from './FormShell';

export function PersonForm({ item }: { item: Partial<Person> }) {
  const S = usePlanner(s => s.S)!, store = usePlanner(s => s.store)!, old = S.people.find(p => p.id === item.id), [name, setName] = useState(item.name ?? '');
  const run = () => {
    if (!old) return;
    if (S.expenses.some(e => e.payer === old.id || e.split.includes(old.id))) return { problem: `${old.name} is part of logged expenses. Change those first.` };
    void remove('people', old, old.name);
  };
  return <FormShell title={old ? 'Edit person' : 'Add person'} submit={old ? 'Save changes' : 'Add person'} remove={old && { label: 'Remove person', run }}
    save={() => { const p = cleaned('people', { id: item.id ?? newId(), name: name.trim() }); return { write: () => store.put('people', p) }; }}>
    <Field id="p-name" label="Name" value={name} onChange={setName} maxLength={40} required autoComplete="off" />
  </FormShell>;
}
