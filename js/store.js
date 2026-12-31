// Storage. The app only uses the object returned by openStore(), so another backend
// (Supabase, Firebase, your own API) can replace these two adapters.
//   mode                       'shared' | 'local'
//   put(coll, item)            create or replace one item; coll: people | stops | expenses | stays | spots
//   del(coll, id)
//   setTrip(trip | null)
//   replaceAll({trip, people, stops, expenses, stays, spots})
// openStore calls onChange(state) each time anything changes, from anyone.
import { clean } from './logic.js';

export const COLLS = ['people', 'stops', 'expenses', 'stays', 'spots'];
const EMPTY = () => ({ trip: null, people: [], stops: [], expenses: [], stays: [], spots: [] });
const tidy = (c, list) => list.map(x => { try { return clean[c](x); } catch { return null; } }).filter(Boolean);

export async function openStore(onChange, onError, onSlow) {
  if (window.claude?.use) {
    const slow = setTimeout(onSlow, 10000);
    const db = await window.claude.use('db').catch(() => null);
    if (db) return sharedStore(db, onChange, onError, () => clearTimeout(slow));
    clearTimeout(slow);
  }
  return localStore(onChange);
}

function sharedStore(db, onChange, onError, onReady) {
  const state = EMPTY(), seen = new Set();
  const got = k => { seen.add(k); if (seen.size === COLLS.length + 1) { onReady(); onChange({ ...state }); } };
  // An empty answer from cache says nothing about what is stored; wait for the server.
  db.doc('trip/main').onSnapshot(s => { if (!s.exists && s.metadata?.fromCache) return; state.trip = s.exists ? clean.trip(s.data()) : null; got('trip'); }, onError);
  for (const c of COLLS) db.collection(c).onSnapshot(q => {
    if (!q.docs.length && q.metadata?.fromCache) return;
    state[c] = tidy(c, q.docs.map(d => ({ ...d.data(), id: d.id }))); got(c);
  }, onError);

  const chain = new Map(); // one write at a time per document
  const queue = (path, job) => { const p = (chain.get(path) || Promise.resolve()).catch(() => {}).then(job); chain.set(path, p); return p; };
  const api = {
    mode: 'shared',
    put: (c, item) => queue(`${c}/${item.id}`, () => db.doc(`${c}/${item.id}`).set(item)),
    del: (c, id) => queue(`${c}/${id}`, () => db.doc(`${c}/${id}`).delete()),
    setTrip: t => queue('trip/main', () => t ? db.doc('trip/main').set(t) : db.doc('trip/main').delete()),
    async replaceAll(next) {
      if (!next.trip) await api.setTrip(null);
      for (const c of COLLS) {
        const keep = new Set((next[c] || []).map(x => x.id));
        for (const old of state[c]) if (!keep.has(old.id)) await api.del(c, old.id);
        for (const x of next[c] || []) await api.put(c, x);
      }
      if (next.trip) await api.setTrip(next.trip);
    },
  };
  return api;
}

function localStore(onChange) {
  const KEY = 'group-trip-planner';
  let state = EMPTY();
  const load = raw => { try { const d = JSON.parse(raw); if (d) { state = { trip: clean.trip(d.trip) }; COLLS.forEach(c => { state[c] = tidy(c, d[c] || []); }); } } catch { /* start empty */ } };
  try { load(localStorage.getItem(KEY)); addEventListener('storage', e => { if (e.key === KEY) { load(e.newValue); onChange({ ...state }); } }); } catch { /* storage blocked */ }
  // Write first: when the browser refuses, the caller gets the error and nothing on screen pretends to be saved.
  const save = async next => { localStorage.setItem(KEY, JSON.stringify(next)); state = next; onChange({ ...state }); };
  queueMicrotask(() => onChange({ ...state }));
  return {
    mode: 'local',
    put: (c, item) => save({ ...state, [c]: [...state[c].filter(x => x.id !== item.id), item] }),
    del: (c, id) => save({ ...state, [c]: state[c].filter(x => x.id !== id) }),
    setTrip: t => save({ ...state, trip: t }),
    replaceAll: next => save({ ...EMPTY(), ...next }),
  };
}

export async function saveFile(filename, text, type) {
  if (window.claude?.use) {
    const d = await window.claude.use('downloads').catch(() => null);
    if (!d) throw new Error('unavailable');
    return d.save({ filename, data: new Blob([text], { type }) });
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: filename });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
