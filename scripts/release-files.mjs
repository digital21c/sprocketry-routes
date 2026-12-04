/**
 * Checks that a release holds exactly the committed files under plugin/
 * (security review SR-47). Pure, so it can be unit-tested; the release
 * build (scripts/build-release.mjs) does the Git and file work.
 */

/** Files that must never ship: hidden files, tests, source maps and logs. */
export const FORBIDDEN = /(^|\/)\.|\.(test|spec)\.js$|\.map$|\.log$/;

/** Git's mode for a symbolic link. */
const LINK = '120000';

/**
 * A committed file under plugin/.
 *
 * @typedef {Object} TrackedFile
 * @property {string} path Path relative to plugin/.
 * @property {string} mode Git file mode, e.g. "100644".
 */

/**
 * Reads the output of `git ls-files -s -z -- plugin`.
 *
 * @param {string} output The command's output.
 * @return {TrackedFile[]} The files, relative to plugin/.
 */
export function parseLsFiles( output ) {
	return output
		.split( '\u0000' )
		.filter( ( entry ) => entry !== '' )
		.map( ( entry ) => {
			const [ meta = '', file = '' ] = entry.split( '\t' );

			return {
				path: file.replace( /^plugin\//, '' ),
				mode: meta.split( ' ' )[ 0 ] ?? '',
			};
		} );
}

/**
 * What is wrong with a release.
 *
 * @param {TrackedFile[]} tracked The committed files under plugin/.
 * @param {string[]}      staged  The files the release would hold, relative to its folder.
 * @return {string[]} Problems; empty when the release is right.
 */
export function releaseProblems( tracked, staged ) {
	const committed = new Set( tracked.map( ( file ) => file.path ) );
	const shipped = new Set( staged );

	return [
		...tracked
			.filter( ( file ) => file.mode === LINK )
			.map( ( file ) => `a link: ${ file.path }` ),
		...tracked
			.filter( ( file ) => FORBIDDEN.test( file.path ) )
			.map( ( file ) => `a file that must not ship: ${ file.path }` ),
		...staged
			.filter( ( file ) => ! committed.has( file ) )
			.map( ( file ) => `not in the commit: ${ file }` ),
		...tracked
			.filter( ( file ) => ! shipped.has( file.path ) )
			.map( ( file ) => `missing from the release: ${ file.path }` ),
	];
}
