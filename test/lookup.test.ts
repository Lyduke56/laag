import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFeature } from '@/lib/photon';
import { rateLimiter } from '@/lib/rateLimit';

const feature = (over = {}) => ({ geometry: { type: 'Point', coordinates: [123.77, 9.55] }, properties: { name: 'Alona Beach', city: 'Panglao', type: 'locality', osm_type: 'W', osm_id: 42, ...over } });
const answer = (features: unknown[], status = 200) => new Response(JSON.stringify({ features }), { status });
const ask = async (body: unknown, ip = '10.0.0.1') => {
  const { POST } = await import('@/app/api/lookup/route');
  return POST(new Request('http://localhost/api/lookup', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
};

describe('reading an answer', () => {
  it('keeps the name, area, position, reach and source', () => {
    expect(readFeature(feature(), 'x')).toEqual({ name: 'Alona Beach', area: 'Panglao', lat: 9.55, lng: 123.77, km: .8, url: 'https://www.openstreetmap.org/way/42' });
  });
  it('drops shapes without a position and never builds a link from odd ids', () => {
    expect(readFeature({ geometry: { type: 'Point', coordinates: [] } }, 'x')).toBeNull();
    expect(readFeature(feature({ osm_type: 'javascript:', osm_id: 'x' }), 'x')?.url).toBe('');
  });
  it('falls back to the address, then to the question', () => {
    expect(readFeature(feature({ name: undefined, housenumber: '5', street: 'Rizal Street' }), 'x')).toMatchObject({ name: '5 Rizal Street', area: 'Rizal Street, Panglao' });
    expect(readFeature(feature({ name: undefined }), 'tita')?.name).toBe('tita');
  });
});

describe('the rate limit', () => {
  it('counts per key and forgets after the window', () => {
    let t = 0; const ok = rateLimiter(2, 1000, () => t);
    expect([ok('a'), ok('a'), ok('a'), ok('b')]).toEqual([true, true, false, true]);
    t = 1001; expect(ok('a')).toBe(true);
  });
});

describe('POST /api/lookup', () => {
  const geocoder = vi.fn<typeof fetch>();
  beforeEach(() => { vi.resetModules(); geocoder.mockReset(); vi.stubGlobal('fetch', geocoder); });
  afterEach(() => vi.unstubAllGlobals());

  it('sends only the question, inside the region', async () => {
    geocoder.mockResolvedValue(answer([feature()]));
    const r = await ask({ name: 'Beach house', text: 'near Alona', near: { lat: 9.6, lng: 123.8 } }), url = new URL(String(geocoder.mock.calls[0][0]));
    expect((await r.json()).hits).toHaveLength(1);
    expect(url.searchParams.get('q')).toBe('Beach house, near Alona');
    expect(url.searchParams.get('bbox')?.split(',')).toHaveLength(4);
    expect(url.searchParams.get('lat')).toBe('9.6');
  });
  it('tries the description alone when both together find nothing', async () => {
    geocoder.mockResolvedValueOnce(answer([])).mockResolvedValueOnce(answer([feature()]));
    expect((await (await ask({ name: 'Beach house', text: 'near Alona' })).json()).hits).toHaveLength(1);
    expect(new URL(String(geocoder.mock.calls[1][0])).searchParams.get('q')).toBe('near Alona');
  });
  it('refuses bad requests without asking the geocoder', async () => {
    for (const body of ['nope', '[]', {}, { text: '  ' }, { text: 5 }, { text: 'x'.repeat(301) }]) expect((await ask(body)).status).toBe(400);
    expect(geocoder).not.toHaveBeenCalled();
  });
  it('stops one visitor after ten lookups and lets another through', async () => {
    geocoder.mockImplementation(async () => answer([]));
    for (let i = 0; i < 10; i++) expect((await ask({ text: 'somewhere' })).status).toBe(200);
    expect((await ask({ text: 'somewhere' })).status).toBe(429);
    expect((await ask({ text: 'somewhere' }, '10.0.0.2')).status).toBe(200);
  });
  it('says so when the geocoder fails', async () => {
    geocoder.mockResolvedValue(answer([], 503)); expect((await ask({ text: 'somewhere' })).status).toBe(502);
  });
});
