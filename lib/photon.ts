// Place lookups through Photon, a geocoder for OpenStreetMap. Runs on the server.
// The public server is for light use with no promise of being up; for more, run your own and set GEOCODER_URL.
import type { LookupHit, LookupRequest } from './lookup';
import { REGION } from './region';

const GEOCODER = process.env.GEOCODER_URL || 'https://photon.komoot.io/api/';
/** Kilometres a result of each type may be off by. */
const REACH: Record<string, number> = { house: .05, street: .4, locality: .8, district: 1.5, city: 4 };
const OSM: Record<string, string> = { N: 'node', W: 'way', R: 'relation' };
const text = (v: unknown) => typeof v === 'string' ? v.slice(0, 160) : '';

type Feature = { geometry?: { type?: string; coordinates?: unknown[] }; properties?: Record<string, unknown> };
export function readFeature(f: Feature, asked: string): LookupHit | null {
  const [lng, lat] = (f.geometry?.coordinates ?? []).map(Number), p = f.properties ?? {}, street = text(p.street);
  if (f.geometry?.type !== 'Point' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const name = text(p.name) || [text(p.housenumber), street].filter(Boolean).join(' ') || asked;
  return {
    name, area: [street !== name && street, text(p.district) || text(p.locality), text(p.city)].filter(Boolean).join(', '), lat, lng, km: REACH[text(p.type)] ?? .1,
    url: OSM[text(p.osm_type)] && Number.isInteger(p.osm_id) ? `https://www.openstreetmap.org/${OSM[text(p.osm_type)]}/${p.osm_id}` : '',
  };
}
/** Tries the name with the description, then each alone, and returns the first set of answers. */
export async function searchPhoton({ name, text: about, near }: LookupRequest, signal: AbortSignal): Promise<LookupHit[]> {
  for (const q of new Set([[name, about].filter(Boolean).join(', '), about, name].filter(Boolean))) {
    const url = new URL(GEOCODER);
    url.search = new URLSearchParams({ q: q.slice(0, 200), limit: '5', lang: 'en', bbox: [REGION.west, REGION.south, REGION.east, REGION.north].join(), ...(near ? { lat: String(near.lat), lon: String(near.lng) } : {}) }).toString();
    const r = await fetch(url, { signal, headers: { accept: 'application/json' }, cache: 'no-store' }); if (!r.ok) throw new Error(`Geocoder answered ${r.status}`);
    const { features } = await r.json() as { features?: Feature[] }, hits = (features ?? []).slice(0, 5).map(f => readFeature(f, q)).filter(h => !!h);
    if (hits.length) return hits;
  }
  return [];
}
