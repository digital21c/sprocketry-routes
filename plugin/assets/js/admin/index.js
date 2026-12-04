/**
 * Entry point of the GPX Files admin page module.
 *
 * Loaded as a native ES module after the classic leaflet.js script.
 *
 * @module admin/index
 */

import { initFileActions } from './file-actions.js';
import { createPreviewMap } from './preview-map.js';
import { initUploadPage, readFilesConfig } from './upload-page.js';

/**
 * Starts one part of the page. A part that fails is reported in the
 * browser's console without stopping the other (security review SR-43).
 *
 * @param {() => void} part Starts the part.
 */
function start( part ) {
	try {
		part();
	} catch ( error ) {
		reportError( error );
	}
}

const root = document.querySelector( '.spr-routes-admin' );

if ( root instanceof HTMLElement ) {
	start( () =>
		initUploadPage( root, {
			createMap: createPreviewMap,
			fetch: window.fetch.bind( window ),
			copy: async ( text ) => navigator.clipboard.writeText( text ),
			now: Date.now,
		} )
	);

	start( () => {
		const config = readFilesConfig( root );

		initFileActions( root, {
			fetch: window.fetch.bind( window ),
			reload: () => window.location.reload(),
			url: config.filesUrl,
			nonce: config.nonce,
			strings: config.strings,
		} );
	} );
}
