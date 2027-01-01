import { fitMap, openForm, toggleLandmarks } from '@/lib/actions';
import { isOpen, mapHandle, usePlanner } from '@/lib/planner';
import { located } from '@/lib/selectors';
import { Icon } from '../art';

/** The stylesheet hides the zoom buttons on phones by their data-act. */
export function MapControls() {
  const here = usePlanner(s => isOpen(s.S) && located(s.S)), on = usePlanner(s => s.landmarks) ?? !here, text = here ? 'Show other landmarks' : 'Show landmarks';
  return <><div id="landmarks"><button type="button" role="switch" aria-checked={on} aria-label={text} title={text} onClick={toggleLandmarks}><i /><span>{text}</span></button></div><div id="controls">
    <button type="button" className="round" data-act="zoomin" aria-label="Zoom in" onClick={() => mapHandle.current?.zoom(1)}><Icon name="plus" /></button>
    <button type="button" className="round" data-act="zoomout" aria-label="Zoom out" onClick={() => mapHandle.current?.zoom(-1)}><Icon name="minus" /></button>
    <button type="button" className="round" data-act="place" aria-label="Add a location" title="Add a location" onClick={() => openForm({ kind: 'place', item: {} })}><Icon name="map-pin-plus" /></button>
    <button type="button" className="round" data-act="fit" aria-label="Fit the trip on the map" title="Fit the trip on the map" onClick={fitMap}><Icon name="scan" /></button>
  </div></>;
}
