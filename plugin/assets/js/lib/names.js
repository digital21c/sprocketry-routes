/**
 * Rules for file names and track names on upload.
 *
 * These mirror the server's rules (plugin/src/Upload/NameRules.php), which
 * are authoritative; checking in the browser only gives earlier feedback.
 *
 * @module lib/names
 */

/** Longest file name, including ".gpx". */
export const MAX_FILE_NAME_LENGTH = 200;

/** Longest track name. */
export const MAX_TRACK_NAME_LENGTH = 200;

/**
 * A plain file name: starts with a letter or digit, then letters, digits,
 * spaces and ._()- only, ending ".gpx".
 */
const FILE_NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._()-]*\.gpx$/iu;

/**
 * Name parts that some web servers would run as scripts, e.g. "ride.php.gpx".
 */
const SCRIPT_PART_PATTERN =
	/\.(php\d*|phtml|phar|pht|cgi|pl|py|rb|sh|asp|aspx|jsp|shtml|htaccess)\./i;

/** Control characters, which are not allowed in names. */
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;

/**
 * Why a file name is not allowed.
 *
 * @typedef {'empty'|'too-long'|'characters'|'extension'|'script'} FileNameProblem
 */

/**
 * Checks a file name.
 *
 * @param {string} name File name, including ".gpx".
 * @return {FileNameProblem|null} The problem, or null if the name is allowed.
 */
export function fileNameProblem( name ) {
	if ( name === '' ) {
		return 'empty';
	}

	if ( [ ...name ].length > MAX_FILE_NAME_LENGTH ) {
		return 'too-long';
	}

	if ( ! /\.gpx$/i.test( name ) ) {
		return 'extension';
	}

	if ( ! FILE_NAME_PATTERN.test( name ) ) {
		return 'characters';
	}

	return SCRIPT_PART_PATTERN.test( name ) ? 'script' : null;
}

/**
 * Suggests an allowed file name based on the uploaded file's name.
 *
 * @param {string} original Name of the uploaded file.
 * @return {string} A cleaned-up name ending ".gpx".
 */
export function suggestFileName( original ) {
	const base = original
		.replace( /\.gpx$/i, '' )
		.replace( /[^\p{L}\p{N} _()-]+/gu, '-' )
		.replace( /-{2,}/g, '-' )
		.replace( /^[^\p{L}\p{N}]+/u, '' )
		.trim();
	const shortened = [ ...( base || 'track' ) ]
		.slice( 0, MAX_FILE_NAME_LENGTH - 4 )
		.join( '' )
		.trim();

	return `${ shortened }.gpx`;
}

/**
 * Why a track name is not allowed.
 *
 * @typedef {'too-long'|'characters'} TrackNameProblem
 */

/**
 * Checks a track name (empty is allowed).
 *
 * @param {string} name Track name.
 * @return {TrackNameProblem|null} The problem, or null if the name is allowed.
 */
export function trackNameProblem( name ) {
	if ( [ ...name ].length > MAX_TRACK_NAME_LENGTH ) {
		return 'too-long';
	}

	return CONTROL_PATTERN.test( name ) ? 'characters' : null;
}

/**
 * The minimal shortcode for a saved file (CLAUDE.md, "Settings": only
 * category and gpx-file, never the current defaults).
 *
 * @param {string} categoryName Category name (its slug is used if the name contains quotes or brackets).
 * @param {string} categorySlug Category slug.
 * @param {string} fileName     File name.
 * @return {string} Shortcode text.
 */
export function minimalShortcode( categoryName, categorySlug, fileName ) {
	const category = /["[\]]/.test( categoryName )
		? categorySlug
		: categoryName;

	return `[gpx-view category="${ category }" gpx-file="${ fileName }"]`;
}
