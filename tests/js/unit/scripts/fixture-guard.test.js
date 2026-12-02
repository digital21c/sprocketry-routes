/**
 * Unit tests for scripts/fixture-guard.mjs.
 */

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import {
	differences,
	fingerprint,
} from '../../../../scripts/fixture-guard.mjs';

/** @type {string[]} */
const folders = [];

/**
 * Makes a temporary folder with some files.
 *
 * @param {Record<string, string>} files Contents by relative path.
 * @return {string} Folder.
 */
function folderWith( files ) {
	const folder = mkdtempSync( path.join( tmpdir(), 'spr-routes-guard-' ) );

	folders.push( folder );

	for ( const [ name, content ] of Object.entries( files ) ) {
		mkdirSync( path.dirname( path.join( folder, name ) ), {
			recursive: true,
		} );
		writeFileSync( path.join( folder, name ), content );
	}

	return folder;
}

afterEach( () => {
	folders
		.splice( 0 )
		.forEach( ( folder ) =>
			rmSync( folder, { recursive: true, force: true } )
		);
} );

describe( 'fixture guard', () => {
	it( 'fingerprints every file, including nested and hidden ones', () => {
		const prints = fingerprint(
			folderWith( { 'a.gpx': 'a', 'e2e/b.gpx': 'b', '.htaccess': 'h' } )
		);

		expect( [ ...prints.keys() ].sort() ).toEqual( [
			'.htaccess',
			'a.gpx',
			path.join( 'e2e', 'b.gpx' ),
		] );
	} );

	it( 'reports changed, added and removed files, and nothing when unchanged', () => {
		const before = fingerprint(
			folderWith( {
				'kept.gpx': 'k',
				'changed.gpx': '1',
				'gone.gpx': 'g',
			} )
		);
		const after = fingerprint(
			folderWith( {
				'kept.gpx': 'k',
				'changed.gpx': '2',
				'new.gpx': 'n',
			} )
		);

		expect( differences( before, after ) ).toEqual( [
			'added: new.gpx',
			'changed: changed.gpx',
			'removed: gone.gpx',
		] );
		expect( differences( before, before ) ).toEqual( [] );
	} );
} );
