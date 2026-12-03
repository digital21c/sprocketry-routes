/**
 * Loading a GPX file, and explaining in the site's language why it could
 * not be loaded or read.
 *
 * The explanations are shown to editors. They come from the translated
 * strings the server passes in, keyed by the error's code, with the English
 * text of the error as a fallback (code review CR-13). The viewer and the
 * shortcode check page share fetchText (code review CR-29).
 *
 * @module lib/reasons
 */

import { GpxError } from './gpx.js';
import { fill } from './format.js';

/**
 * Why a file could not be downloaded.
 */
export class DownloadError extends Error {
	/**
	 * Creates the error.
	 *
	 * @param {number} status HTTP status of the response.
	 */
	constructor( status ) {
		super( `the file could not be downloaded (HTTP ${ status })` );
		this.name = 'DownloadError';
		/** HTTP status of the response. */
		this.status = status;
	}
}

/**
 * Loads a file as text from the same site.
 *
 * @param {string}       url      File URL.
 * @param {typeof fetch} [client] HTTP client (tests pass a stand-in).
 * @return {Promise<string>} File contents.
 * @throws {DownloadError} If the server does not answer with success.
 */
export async function fetchText( url, client = fetch ) {
	const response = await client( url, { credentials: 'same-origin' } );

	if ( ! response.ok ) {
		throw new DownloadError( response.status );
	}

	return response.text();
}

/**
 * Translated keys for each reading error.
 */
const GPX_KEYS = Object.freeze( {
	malformed: 'reasonMalformed',
	'not-gpx': 'reasonNotGpx',
	'bad-coordinate': 'reasonBadCoordinate',
	'too-few-points': 'reasonTooFewPoints',
} );

/**
 * Explains an error in the site's language.
 *
 * @param {unknown}                error   What was thrown while loading or reading the file.
 * @param {Record<string, string>} strings Translated text.
 * @return {string} Plain-text explanation for editors.
 */
export function reasonText( error, strings ) {
	if ( error instanceof GpxError ) {
		const template = strings[ GPX_KEYS[ error.code ] ];

		return template
			? fill( template, { point: String( error.point ?? '' ) } )
			: error.message;
	}

	if ( error instanceof DownloadError ) {
		return strings.reasonDownload
			? fill( strings.reasonDownload, { status: String( error.status ) } )
			: error.message;
	}

	return error instanceof Error ? error.message : String( error );
}
