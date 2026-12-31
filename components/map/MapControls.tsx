import { fitMap, openForm } from '@/lib/actions';
import { mapHandle } from '@/lib/planner';
import { Icon } from '../art';

/** The stylesheet hides the zoom buttons on phones by their data-act. */
export function MapControls() {
  return <div id="controls">
    <button type="button" className="round" data-act="zoomin" aria-label="Zoom in" onClick={() => mapHandle.current?.zoom(1)}><Icon name="plus" /></button>
    <button type="button" className="round" data-act="zoomout" aria-label="Zoom out" onClick={() => mapHandle.current?.zoom(-1)}><Icon name="minus" /></button>
    <button type="button" className="round" data-act="place" aria-label="Add a location" title="Add a location" onClick={() => openForm({ kind: 'place', item: {} })}><Icon name="map-pin-plus" /></button>
    <button type="button" className="round" data-act="fit" aria-label="Fit the route on the map" onClick={fitMap}><Icon name="scan" /></button>
  </div>;
}
