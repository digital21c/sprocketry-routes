/**
 * Checks the contents of a GPX file exactly as a map does: read it, build
 * its profile and run the data checks.
 *
 * @module lib/file-check
 */

import { checkRoute } from './checks.js';
import { parseGpx } from './gpx.js';
import { buildProfile } from './profile.js';

/** @typedef {import('./checks.js').Warning} Warning */

/**
 * What is wrong with a file.
 *
 * @typedef {Object} FileCheck
 * @property {string|null} error    Why the file cannot be read (maps show "unavailable"), or null.
 * @property {Warning[]}   warnings Data warnings, when the file could be read.
 */

/**
 * Checks a GPX file's text.
 *
 * @param {string} text GPX text.
 * @param {number} now  Current time in milliseconds since 1970.
 * @return {FileCheck} The result.
 */
export function checkGpxText( text, now ) {
	let track;

	try {
		track = parseGpx( text );
	} catch ( error ) {
		return {
			error: error instanceof Error ? error.message : String( error ),
			warnings: [],
		};
	}

	const profile = buildProfile( track );

	return {
		error: null,
		warnings: checkRoute( profile.points, track.emptySegments, now ),
	};
}
