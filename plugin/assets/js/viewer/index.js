/**
 * Entry point of the viewer module: starts every viewer on the page.
 *
 * Loaded as a native ES module (deferred), after the classic leaflet.js
 * script has defined the global `L`. Each viewer starts independently, so a
 * failure in one never affects the others.
 *
 * @module viewer/index
 */

import { createLeafletMap } from './map.js';
import { initViewer } from './viewer.js';

for ( const root of document.querySelectorAll(
	'.spr-routes-viewer:not(.spr-routes-viewer--unavailable)'
) ) {
	if ( root instanceof HTMLElement ) {
		// A viewer shows whatever it managed to draw before an unexpected
		// error; catching it here keeps that error from going unhandled and
		// from touching the other viewers (code review CR-07).
		initViewer( root, { createMap: createLeafletMap } ).catch( () => {} );
	}
}
