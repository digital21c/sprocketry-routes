/**
 * Judges whether the GPX folder protections are working, from responses the
 * admin page's browser received (upload release design note, part B).
 *
 * The check runs in the browser so the server never makes outside requests.
 *
 * @module lib/protection
 */

/**
 * What the browser saw.
 *
 * @typedef {Object} ProtectionProbe
 * @property {{status: number, headers: Headers} | null} file   Response for one GPX file, or null if the library is empty.
 * @property {{status: number} | null}                   folder Response for the folder itself (a listing attempt).
 */

/**
 * A protection that is missing.
 *
 * @typedef {'download'|'type'|'nosniff'|'listing'} Missing
 */

/**
 * Overall result.
 *
 * @typedef {Object} ProtectionStatus
 * @property {'protected'|'not-protected'|'broken'|'unchecked'} state   Overall state.
 * @property {Missing[]}                                        missing Protections not in place (for "not-protected").
 */

/**
 * Evaluates the probe responses.
 *
 * - "unchecked": there is no GPX file to test yet.
 * - "broken": the server failed to serve a GPX file at all (e.g. HTTP 500),
 *   which would also break the maps.
 * - "not-protected": some protections are missing.
 *
 * @param {ProtectionProbe} probe Responses.
 * @return {ProtectionStatus} The status.
 */
export function evaluateProtection( probe ) {
	if ( probe.file === null ) {
		return { state: 'unchecked', missing: [] };
	}

	if ( probe.file.status < 200 || probe.file.status >= 300 ) {
		return { state: 'broken', missing: [] };
	}

	const headers = probe.file.headers;
	/** @type {Missing[]} */
	const missing = [];

	if (
		! /^\s*attachment\b/i.test( headers.get( 'content-disposition' ) ?? '' )
	) {
		missing.push( 'download' );
	}

	if ( ! /gpx/i.test( headers.get( 'content-type' ) ?? '' ) ) {
		missing.push( 'type' );
	}

	if (
		( headers.get( 'x-content-type-options' ) ?? '' )
			.trim()
			.toLowerCase() !== 'nosniff'
	) {
		missing.push( 'nosniff' );
	}

	if ( probe.folder !== null && probe.folder.status === 200 ) {
		missing.push( 'listing' );
	}

	return {
		state: missing.length === 0 ? 'protected' : 'not-protected',
		missing,
	};
}
