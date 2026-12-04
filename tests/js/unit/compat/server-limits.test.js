/**
 * The browser's limits and default colour must match the server's
 * definitions, which are authoritative (security review SR-39). A limit
 * raised on one side only would make the browser refuse what the server
 * accepts, or the reverse.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
	DEFAULT_TRACK_COLOUR,
	MAX_RIDES,
} from '../../../../plugin/assets/js/lib/config.js';
import {
	MAX_FILE_NAME_BYTES,
	MAX_FILE_NAME_LENGTH,
	MAX_TRACK_NAME_LENGTH,
} from '../../../../plugin/assets/js/lib/names.js';
import { TOLERANCE_LIMITS } from '../../../../plugin/assets/js/lib/reduce.js';

const PLUGIN = resolve( import.meta.dirname, '../../../../plugin' );

/**
 * A PHP class constant's number, read from its source file.
 *
 * @param {string} file Path inside plugin/src.
 * @param {string} name Constant name.
 * @return {number} Its value.
 */
function phpConstant( file, name ) {
	const source = readFileSync( `${ PLUGIN }/src/${ file }`, 'utf8' );
	const match = new RegExp( `const ${ name } = ([0-9.]+);` ).exec( source );

	if ( ! match ) {
		throw new Error( `${ name } not found in ${ file }` );
	}

	return Number( match[ 1 ] );
}

describe( 'browser and server definitions', () => {
	it( 'share the tolerance limits', () => {
		expect( TOLERANCE_LIMITS ).toEqual( {
			min: phpConstant( 'Settings/FieldRules.php', 'TOLERANCE_MIN' ),
			max: phpConstant( 'Settings/FieldRules.php', 'TOLERANCE_MAX' ),
		} );
	} );

	it( 'share the name limits', () => {
		expect( [
			MAX_FILE_NAME_LENGTH,
			MAX_FILE_NAME_BYTES,
			MAX_TRACK_NAME_LENGTH,
		] ).toEqual(
			[
				'MAX_FILE_NAME_LENGTH',
				'MAX_FILE_NAME_BYTES',
				'MAX_TRACK_NAME_LENGTH',
			].map( ( name ) => phpConstant( 'Upload/NameRules.php', name ) )
		);
	} );

	it( 'share the most rides an overview shows', () => {
		expect( MAX_RIDES ).toBe(
			phpConstant( 'Shortcode/MapInspector.php', 'MAX_RIDES' )
		);
	} );

	it( 'share the default track colour', () => {
		expect(
			readFileSync( `${ PLUGIN }/src/Settings/Schema.php`, 'utf8' )
		).toContain(
			`Setting::colour( 'color', '${ DEFAULT_TRACK_COLOUR }' )`
		);
		expect(
			readFileSync(
				`${ PLUGIN }/assets/css/sprocketry-routes.css`,
				'utf8'
			)
		).toContain( `--spr-routes-track-color: ${ DEFAULT_TRACK_COLOUR };` );

		// One definition in the assets: the stylesheet and lib/config.js.
		for ( const file of [
			'assets/css/admin.css',
			'assets/js/admin/preview-map.js',
			'assets/js/admin/upload-page.js',
		] ) {
			expect(
				readFileSync( `${ PLUGIN }/${ file }`, 'utf8' )
			).not.toContain( DEFAULT_TRACK_COLOUR );
		}
	} );
} );
