import { LIMITS, type LookupRequest } from '@/lib/lookup';
import { searchPhoton } from '@/lib/photon';
import { hasPin } from '@/lib/places';
import { rateLimiter } from '@/lib/rateLimit';

const perVisitor = rateLimiter(10, 60_000), everyone = rateLimiter(60, 60_000);
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } });

function parse(v: unknown): LookupRequest | null {
  if (!v || typeof v !== 'object') return null;
  const { name = '', text = '', near = null } = v as Record<string, unknown>;
  if (typeof name !== 'string' || typeof text !== 'string' || name.length > LIMITS.name || text.length > LIMITS.text || !(name + text).trim()) return null;
  const p = near as { lat: number; lng: number } | null;
  return { name: name.trim(), text: text.trim(), near: hasPin(p) ? { lat: p.lat, lng: p.lng } : null };
}

/** Looks a described place up on OpenStreetMap. Nothing is stored or logged. */
export async function POST(request: Request) {
  // Behind a proxy this is the visitor's address; without one it can be made up, so there is also a limit for everyone.
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (Number(request.headers.get('content-length') ?? 0) > 4000) return fail(413, 'Too long');
  const query = parse(await request.json().catch(() => null)); if (!query) return fail(400, 'Describe the place in a few words');
  if (!perVisitor(visitor) || !everyone('all')) return fail(429, 'Too many lookups');
  try {
    return Response.json({ hits: await searchPhoton(query, AbortSignal.any([request.signal, AbortSignal.timeout(10_000)])) }, { headers: { 'cache-control': 'no-store' } });
  } catch { return fail(502, 'The place lookup did not answer'); }
}
