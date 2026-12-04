/**
 * Entry point of the viewer module: starts every viewer and Trip overview
 * map on the page.
 *
 * Loaded as a native ES module (deferred), after the classic leaflet.js
 * script has defined the global `L`. Each one starts independently, so a
 * failure in one never affects the others.
 *
 * @module viewer/index
 */

import { readSharedStrings } from '../lib/config.js';
import { createLeafletMap, createOverviewMap } from './map.js';
import { initOverview } from './overview.js';
import { initViewer } from './viewer.js';

// The translated strings come once per page, as this module's data, which
// WordPress prints (security review SR-31).
const strings = readSharedStrings(
	document.getElementById( 'wp-script-module-data-sprocketry-routes-viewer' )
		?.textContent ?? ''
);

for ( const root of document.querySelectorAll(
	'.spr-routes-viewer:not(.spr-routes-viewer--unavailable)'
) ) {
	if ( ! ( root instanceof HTMLElement ) ) {
		continue;
	}

	// Each shows whatever it managed to draw before an unexpected error;
	// catching it here keeps that error from going unhandled and from
	// touching the others (code review CR-07).
	if ( root.classList.contains( 'spr-routes-overview' ) ) {
		initOverview( root, { createMap: createOverviewMap, strings } ).catch(
			() => {}
		);
	} else {
		initViewer( root, { createMap: createLeafletMap, strings } ).catch(
			() => {}
		);
	}
}
