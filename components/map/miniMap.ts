// The small map under a place field.
import L from 'leaflet';
import type { MaybePoint, Point } from '@/lib/types';
import { hasPin } from '@/lib/places';
import { baseMap, pinIcon, ring } from './baseMap';

export type MiniMap = ReturnType<typeof miniMap>;
export function miniMap(el: HTMLElement, start: MaybePoint & { km: number }, near: Partial<MaybePoint> | null | undefined, onTap: (p: Point) => void) {
  const base = baseMap(el, { labels: 12 }), { map } = base, renderer = L.svg({ padding: .5 }).addTo(map);
  let pin: L.Marker | null = null, circle: L.Circle | null = null;
  if (hasPin(start)) map.setView([start.lat, start.lng], start.km > 2 ? 10.5 : 12.5, { animate: false });
  else if (hasPin(near)) map.setView([near.lat, near.lng], 11, { animate: false });
  map.on('click', e => onTap({ lat: e.latlng.lat, lng: e.latlng.lng }));
  return {
    destroy: base.destroy,
    /** Moves the pin. With `km` it sits in a dashed circle; with `zoom` the map goes to it. */
    show({ lat, lng }: Point, km: number, zoom?: number) {
      if (base.isDead()) return;
      pin?.remove(); circle?.remove(); circle = null; pin = L.marker([lat, lng], { icon: pinIcon() }).addTo(map);
      if (km) circle = ring([lat, lng], km, 'var(--accent)', { renderer, weight: 1.5, fillOpacity: .08 }).addTo(map);
      if (!zoom) return;
      if (!km) return base.fly([[lat, lng]], { maxZoom: zoom, duration: .9 });
      const b = L.latLng(lat, lng).toBounds(km * 2300); base.fly([[b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]], { maxZoom: 13.5, duration: .9 });
    },
  };
}
