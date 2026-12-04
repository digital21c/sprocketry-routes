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
 * How long a file may take to download, in milliseconds. A stalled request
 * would otherwise hold a map, or a whole Trip overview, for minutes; after
 * this the file counts as not available, like any unreadable file (SR-35).
 */
export const FETCH_TIME_LIMIT_MS = 30000;

/**
 * How many files a page downloads at once. A large Trip overview, or the
 * shortcode check page, would otherwise send every request together, and
 * several readers at once could delay other readers' pages (SR-29).
 */
export const PARALLEL_DOWNLOADS = 6;

/**
 * Loads a file as text from the same site.
 *
 * @param {string}       url       File URL.
 * @param {typeof fetch} [client]  HTTP client (tests pass a stand-in).
 * @param {number}       [timeout] Time limit in milliseconds.
 * @return {Promise<string>} File contents.
 * @throws {DownloadError} If the server does not answer with success.
 * @throws {Error} If the time limit passes first, or the network fails.
 */
export async function fetchText(
	url,
	client = fetch,
	timeout = FETCH_TIME_LIMIT_MS
) {
	const response = await client( url, {
		credentials: 'same-origin',
		signal: AbortSignal.timeout( timeout ),
	} );

	if ( ! response.ok ) {
		throw new DownloadError( response.status );
	}

	return response.text();
}

/**
 * Runs a task for each item, at most `limit` at a time, and gives the
 * results in the items' order.
 *
 * @template T, R
 * @param {T[]}                                    items   Items.
 * @param {(item: T, index: number) => Promise<R>} task    Task for one item; it should not throw.
 * @param {number}                                 [limit] Most tasks running at once.
 * @return {Promise<R[]>} The results.
 */
export async function mapLimited( items, task, limit = PARALLEL_DOWNLOADS ) {
	/** @type {R[]} */
	const results = new Array( items.length );
	let next = 0;

	/** Takes the next item until none is left. */
	const worker = async () => {
		while ( next < items.length ) {
			const index = next;

			next += 1;
			results[ index ] = await task(
				/** @type {T} */ ( items[ index ] ),
				index
			);
		}
	};

	await Promise.all(
		Array.from( { length: Math.min( limit, items.length ) }, worker )
	);

	return results;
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
