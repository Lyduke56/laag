// Asks this site's own server to look a place up on OpenStreetMap. See app/api/lookup/route.ts.
import { inRegion, nameAt } from './geo';
import { hasPin, km } from './places';
import type { MaybePoint, Place } from './types';

export const LIMITS = { name: 120, text: 300 };
export type LookupRequest = { name: string; text: string; near: { lat: number; lng: number } | null };
export type LookupHit = Pick<Place, 'name' | 'area' | 'lat' | 'lng'> & { km: number; url: string };
export class LookupError extends Error { constructor(public code: string) { super(code); } }

export async function lookUp({ name = '', text, near, signal }: { name?: string; text: string; near?: Partial<MaybePoint> | null; signal: AbortSignal }): Promise<LookupHit[]> {
  const body: LookupRequest = { name: name.slice(0, LIMITS.name), text: text.slice(0, LIMITS.text), near: hasPin(near) ? { lat: near.lat, lng: near.lng } : null };
  const r = await fetch('/api/lookup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal });
  if (!r.ok) throw new LookupError(r.status === 429 ? 'busy' : 'failed');
  const { hits } = await r.json() as { hits: LookupHit[] }, out: LookupHit[] = [];
  for (const p of hits) if (await inRegion(p.lat, p.lng) && !out.some(o => km(o, p) < .05)) out.push({ ...p, area: p.area || await nameAt(p.lat, p.lng).catch(() => '') });
  return out.slice(0, 3);
}
export const trouble = (e: unknown) => e instanceof LookupError && e.code === 'busy' ? 'Too many lookups just now. Try again in a few minutes, or tap the map.' : 'The lookup did not finish. Try again, or tap the map.';
