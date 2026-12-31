'use client';
import dynamic from 'next/dynamic';

/**
 * The planner runs only in the browser: the trip is stored there, Leaflet needs a window, and dates follow the
 * visitor's clock. The server sends this short placeholder.
 */
export const PlannerLoader = dynamic(() => import('./Planner'), {
  ssr: false,
  loading: () => <><div id="map" aria-hidden /><main id="sheet"><div id="grab" /><header id="head"><h1>Group trip planner</h1><p>Opening your trip…</p></header></main></>,
});
