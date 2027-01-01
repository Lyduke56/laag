// How tall the panel is on a phone, and how much of the map it covers. Browser only.
import { isOpen, usePlanner, type Snap } from './planner';
import type { Tab } from './types';

/** Wide screens dock the panel beside the map; the stylesheet uses the same width. */
export const wide = matchMedia('(min-width:760px)');
const NAV = 68;
const tripOpen = () => isOpen(usePlanner.getState().S);
const space = () => innerHeight - (tripOpen() ? NAV : 0);
export function panelHeight(snap: Snap) {
  if (snap === 'peek') return 178;
  return snap === 'full' ? space() - 12 : Math.round(space() * .56);
}
/** How narrow the panel can be on a wide screen, and how wide: a strip of map always stays. */
export const MIN_PAGE = 420;
export const maxPage = () => Math.max(MIN_PAGE, innerWidth - 90);
/** Widths before anyone drags the edge; the stylesheet has the same ones. */
const USUAL: Record<Tab, () => number> = { plan: () => Math.min(460, innerWidth * .58), stays: () => Math.min(520, innerWidth * .58), calendar: () => Math.min(1160, maxPage()), budget: () => Math.min(920, maxPage()), group: () => Math.min(660, maxPage()) };
export const pageWidth = (tab: Tab) => { const w = usePlanner.getState().widths[tab]; return w ? Math.min(w, maxPage()) : USUAL[tab](); };
/** Room the panel takes from the map, as [left, bottom]. */
export function covered(): [number, number] {
  const { snap, ui } = usePlanner.getState();
  if (!wide.matches) return [0, innerHeight - space() + panelHeight(snap === 'full' ? 'half' : snap)];
  if (!tripOpen()) return [document.getElementById('sheet')?.offsetWidth ?? 0, 0];
  // Under a very wide panel, aim for the part of the map that is left rather than for nothing.
  return [Math.min(innerWidth * .8, pageWidth(ui.tab)), 0];
}
