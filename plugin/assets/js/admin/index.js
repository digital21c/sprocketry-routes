/**
 * Entry point of the GPX Files admin page module.
 *
 * Loaded as a native ES module after the classic leaflet.js script.
 *
 * @module admin/index
 */

import { initFileActions } from './file-actions.js';
import { createPreviewMap } from './preview-map.js';
import { initUploadPage, readAdminConfig } from './upload-page.js';

const root = document.querySelector( '.spr-routes-admin' );

if ( root instanceof HTMLElement ) {
	initUploadPage( root, {
		createMap: createPreviewMap,
		fetch: window.fetch.bind( window ),
		copy: async ( text ) => navigator.clipboard.writeText( text ),
		now: Date.now,
	} );

	const config = readAdminConfig( root );

	initFileActions( root, {
		fetch: window.fetch.bind( window ),
		reload: () => window.location.reload(),
		url: config.filesUrl,
		nonce: config.nonce,
		strings: config.strings,
	} );
}
