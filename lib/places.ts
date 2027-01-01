import type { MaybePoint, Point } from './types';

// The country's extent, Kalayaan and Batanes included.
const PH = { south: 4.3, west: 114, north: 21.4, east: 127 };
export const inPH = (lat: number, lng: number) => lat >= PH.south && lat <= PH.north && lng >= PH.west && lng <= PH.east;
export const hasPin = <T extends Partial<MaybePoint>>(s: T | null | undefined): s is T & Point => Number.isFinite(s?.lat) && Number.isFinite(s?.lng);
/** Straight-line distance. */
export function km(a: Point, b: Point) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2), y = Math.sin((b.lng - a.lng) * r / 2);
  return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a.lat * r) * Math.cos(b.lat * r) * y * y));
}
/** Places closer than this, in km, count as the same one. */
export const SAME = .3;
/** 0.34 -> "350 m", 2.04 -> "2 km". */
export const dist = (k: number) => k < .975 ? `${Math.max(50, Math.round(k * 20) * 50)} m` : `${k < 10 ? k.toFixed(1).replace('.0', '') : Math.round(k)} km`;
/** The first part of an address: "Panglao" from "Panglao, Bohol". */
export const town = (s?: { place?: string } | null) => s?.place?.split(',')[0] || '';

/** Reads "9.65, 123.85" or a full Google Maps link. Null when neither. */
export function parseLocation(text: string): (Point & { name: string }) | null {
  const t = text.trim(), N = '(-?\\d{1,3}(?:\\.\\d+)?)', link = /^https?:/.test(t);
  const m = t.match(new RegExp(`^${N}\\s*,\\s*${N}$`))
    || (link ? t.match(new RegExp(`!3d${N}!4d${N}`)) || t.match(new RegExp(`[?&](?:q|query|ll|destination)=${N}(?:,|%2C)${N}`)) || t.match(new RegExp(`@${N},${N}`)) : null);
  if (!m) return null;
  const lat = +m[1], lng = +m[2];
  if (Math.abs(lat) > 85 || Math.abs(lng) > 180) return null;
  let name = '';
  try { name = decodeURIComponent((t.match(/\/place\/([^/@]+)/)?.[1] || '').replace(/\+/g, ' ')); } catch { /* malformed escape */ }
  return { lat, lng, name };
}
/** A Google Maps link to one stop, or directions through several. */
export function directionsUrl(stops: MaybePoint[]) {
  const p = stops.filter(hasPin).map(s => `${s.lat},${s.lng}`);
  if (!p.length) return '';
  if (p.length === 1) return `https://www.google.com/maps/search/?api=1&query=${p[0]}`;
  const mid = p.slice(1, -1).slice(0, 9).join('|');
  return `https://www.google.com/maps/dir/?api=1&origin=${p[0]}&destination=${p.at(-1)}` + (mid ? `&waypoints=${encodeURIComponent(mid)}` : '');
}
