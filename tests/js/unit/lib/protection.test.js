/**
 * Unit tests for lib/protection.js (criterion 22).
 */

import { describe, expect, it } from 'vitest';

import { evaluateProtection } from '../../../../plugin/assets/js/lib/protection.js';

const GOOD = {
	'content-disposition': 'attachment',
	'content-type': 'application/gpx+xml',
	'x-content-type-options': 'nosniff',
};

/**
 * A GPX file response.
 *
 * @param {Record<string, string>} headers Response headers.
 * @param {number}                 status  HTTP status.
 * @return {{status: number, headers: Headers}} Response.
 */
function file( headers, status = 200 ) {
	return { status, headers: new Headers( headers ) };
}

describe( 'evaluateProtection', () => {
	it( 'reports protected when every header is right and listing is blocked', () => {
		expect(
			evaluateProtection( {
				file: file( GOOD ),
				folder: { status: 403 },
			} )
		).toEqual( { state: 'protected', missing: [] } );
	} );

	it( 'names each missing protection', () => {
		expect(
			evaluateProtection( { file: file( {} ), folder: { status: 200 } } )
		).toEqual( {
			state: 'not-protected',
			missing: [ 'download', 'type', 'nosniff', 'listing' ],
		} );
	} );

	it( 'accepts attachment with a file name and ignores a missing folder probe', () => {
		const result = evaluateProtection( {
			file: file( {
				...GOOD,
				'content-disposition': 'attachment; filename="a.gpx"',
			} ),
			folder: null,
		} );

		expect( result.state ).toBe( 'protected' );
	} );

	it( 'reports broken when the file cannot be fetched, and unchecked with no files', () => {
		expect(
			evaluateProtection( { file: file( GOOD, 500 ), folder: null } )
				.state
		).toBe( 'broken' );
		expect( evaluateProtection( { file: null, folder: null } ).state ).toBe(
			'unchecked'
		);
	} );
} );
