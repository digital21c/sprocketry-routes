/**
 * Fingerprints the committed test fixtures, so `npm run check` can fail if
 * the end-to-end tests change them.
 *
 * The test site must work on a copy of the fixtures (scripts/playground.mjs).
 * If it ever writes into the fixtures themselves again, demos, later runs and
 * commits would silently pick up test output. WordPress Playground may write
 * files back only when its server stops, so the check compares the fixtures
 * before the end-to-end step with the fixtures after it has finished.
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Fingerprints every file under a folder.
 *
 * @param {string} folder Folder to fingerprint.
 * @return {Map<string, string>} SHA-256 of each file, by path relative to the folder.
 */
export function fingerprint( folder ) {
	/** @type {Map<string, string>} */
	const files = new Map();

	for ( const entry of readdirSync( folder, {
		recursive: true,
		withFileTypes: true,
	} ) ) {
		if ( entry.isFile() ) {
			const full = path.join( entry.parentPath, entry.name );

			files.set(
				path.relative( folder, full ),
				createHash( 'sha256' )
					.update( readFileSync( full ) )
					.digest( 'hex' )
			);
		}
	}

	return files;
}

/**
 * Lists the differences between two fingerprints.
 *
 * @param {Map<string, string>} before Before the run.
 * @param {Map<string, string>} after  After the run.
 * @return {string[]} One line per changed, added or removed file, sorted.
 */
export function differences( before, after ) {
	/** @type {string[]} */
	const lines = [];

	for ( const [ file, hash ] of before ) {
		if ( ! after.has( file ) ) {
			lines.push( `removed: ${ file }` );
		} else if ( after.get( file ) !== hash ) {
			lines.push( `changed: ${ file }` );
		}
	}

	for ( const file of after.keys() ) {
		if ( ! before.has( file ) ) {
			lines.push( `added: ${ file }` );
		}
	}

	return lines.sort();
}
