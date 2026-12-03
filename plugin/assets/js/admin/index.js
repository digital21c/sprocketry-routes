/**
 * Entry point of the GPX Files admin page module.
 *
 * Loaded as a native ES module after the classic leaflet.js script.
 *
 * @module admin/index
 */

import { createPreviewMap } from './preview-map.js';
import { initUploadPage } from './upload-page.js';

const root = document.querySelector( '.spr-routes-admin' );

if ( root instanceof HTMLElement ) {
	initUploadPage( root, {
		createMap: createPreviewMap,
		fetch: window.fetch.bind( window ),
		copy: async ( text ) => navigator.clipboard.writeText( text ),
		now: Date.now,
	} );
}
