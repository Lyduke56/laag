// How tall the panel is on a phone, and how much of the map it covers. Browser only.
import { isOpen, usePlanner, type Snap } from './planner';

/** Wide screens dock the panel beside the map; the stylesheet uses the same width. */
export const wide = matchMedia('(min-width:760px)');
const NAV = 68;
const tripOpen = () => isOpen(usePlanner.getState().S);
const space = () => innerHeight - (tripOpen() ? NAV : 0);
export function panelHeight(snap: Snap) {
  if (snap === 'peek') return 178;
  return snap === 'full' ? space() - 12 : Math.round(space() * (usePlanner.getState().ui.tab === 'stays' ? .64 : .56));
}
/** Room the panel takes from the map, as [left, bottom]. */
export function covered(): [number, number] {
  const { snap, ui } = usePlanner.getState();
  if (!wide.matches) return [0, innerHeight - space() + panelHeight(snap === 'full' ? 'half' : snap)];
  if (!tripOpen()) return [document.getElementById('sheet')?.offsetWidth ?? 0, 0];
  return [Math.min(innerWidth * .58, ui.tab === 'plan' ? 460 : ui.tab === 'stays' ? 620 : innerWidth), 0];
}
