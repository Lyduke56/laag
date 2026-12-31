import { useId, type CSSProperties } from 'react';
import { homeArt, landmarkArt, MINE, sceneArt } from '@/lib/art';
import { ICONS, type IconName } from '@/lib/icons';
import { initials } from '@/lib/text';
import { personColor, personName } from '@/lib/selectors';
import type { Category, StayKind, TripState } from '@/lib/types';

/** Style with CSS custom properties: vars({ c: 'red' }) sets --c. */
export const vars = (custom: Record<string, string | number>, style: CSSProperties = {}): CSSProperties =>
  ({ ...Object.fromEntries(Object.entries(custom).map(([k, v]) => [`--${k}`, v])), ...style }) as CSSProperties;

export const CATEGORY_ICON: Record<Category, IconName> = { travel: 'bus', stay: 'bed-double', food: 'utensils', sight: 'camera', activity: 'waves', shop: 'shopping-bag', other: 'ticket' };

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}
/** A landmark in its niche. */
export function Sticker({ name, size = 56 }: { name?: string; size?: number }) {
  const art = landmarkArt(name); if (!art) return null;
  return <span className="niche" style={vars({ z: `${size}px`, w: art.wash })} aria-hidden><svg viewBox="0 0 64 64" dangerouslySetInnerHTML={{ __html: art.svg }} /></span>;
}
/** The mark for a place the group added. */
export function Mine({ size }: { size: number }) {
  return <span className="niche own" style={vars({ z: `${size}px` })} aria-hidden><svg viewBox="0 0 24 24" dangerouslySetInnerHTML={{ __html: MINE }} /></span>;
}
export function Scene({ hour }: { hour: number }) {
  return <svg className="scene" viewBox="0 0 240 300" preserveAspectRatio="xMidYMax slice" aria-hidden dangerouslySetInnerHTML={{ __html: sceneArt(hour) }} />;
}
/** A drawing for a place to stay, always the same for the same id. */
export function Home({ id, kind }: { id: string; kind: StayKind }) {
  const gradient = useId();
  return <svg className="home" viewBox="0 -96 320 336" preserveAspectRatio="xMidYMax slice" aria-hidden dangerouslySetInnerHTML={{ __html: homeArt(id, kind, gradient) }} />;
}
export function Avatar({ S, id, className = '' }: { S: TripState; id: string; className?: string }) {
  const name = personName(S, id);
  return <span className={`av ${className}`} style={vars({ c: personColor(S, id) })} title={name}>{initials(name)}</span>;
}
