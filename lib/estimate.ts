// Estimates a spot from a description. Runs in the browser, so what people type stays on their device.
import { barangayAt, barangaySizes, inRegion, loadData } from './geo';
import { buildIndex, readClues, type Clue, type Index } from './locate';
import { SPOTS } from './region';
import { BUILDINGS } from './stays-data';
import type { MaybePoint } from './types';

let index: Index | undefined;
const getIndex = async () => index ??= buildIndex((await loadData()).places, SPOTS, BUILDINGS);

/** A circle's middle can land in the sea. If there is land inside the circle, move to the nearest of it. */
async function ashore(p: Clue): Promise<Clue> {
  if (p.km < .3 || await barangayAt(p.lat, p.lng)) return p;
  for (let d = .2; d <= Math.min(p.km, 6); d += Math.max(.2, p.km / 8)) for (let a = 0; a < 12; a++) {
    const lat = p.lat + d * Math.cos(a * Math.PI / 6) / 111.2, lng = p.lng + d * Math.sin(a * Math.PI / 6) / 109.5;
    if (await barangayAt(lat, lng)) return { ...p, lat, lng };
  }
  return p;
}
/** Up to two circles from the words alone. */
export async function estimate(text: string, near?: Partial<MaybePoint> | null): Promise<Clue[]> {
  const ix = await getIndex(), sizes = await barangaySizes().catch(() => new Map<string, number>()), out: Clue[] = [];
  for (const c of readClues(text, ix, { near, size: e => sizes.get(`${e.name}|${e.area}`) ?? 1.3 })) {
    const p = await ashore(c); if (await inRegion(p.lat, p.lng)) out.push(p);
  }
  return out.slice(0, 2);
}
