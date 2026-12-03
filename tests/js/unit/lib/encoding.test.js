/**
 * Tests for lib/encoding.js (code review finding CR-05).
 */

import { describe, expect, it } from 'vitest';

import { decodeGpx } from '../../../../plugin/assets/js/lib/encoding.js';

/**
 * Bytes of a GPX file whose track name is "Café", in a given encoding.
 *
 * @param {string}   declaration XML declaration, or "".
 * @param {number[]} name        Bytes of the name.
 * @param {number[]} [prefix]    Bytes before everything (a byte order mark).
 * @return {Uint8Array} File contents.
 */
function file( declaration, name, prefix = [] ) {
	const ascii = ( /** @type {string} */ text ) =>
		Array.from( text, ( c ) => c.charCodeAt( 0 ) );

	return new Uint8Array( [
		...prefix,
		...ascii( `${ declaration }<gpx><trk><name>` ),
		...name,
		...ascii( '</name></trk></gpx>' ),
	] );
}

const CAFE_UTF8 = [ 0x43, 0x61, 0x66, 0xc3, 0xa9 ];
const CAFE_LATIN1 = [ 0x43, 0x61, 0x66, 0xe9 ];

describe( 'decodeGpx', () => {
	it( 'reads UTF-8 with or without a declaration or byte order mark', () => {
		for ( const bytes of [
			file( '', CAFE_UTF8 ),
			file( '<?xml version="1.0" encoding="UTF-8"?>', CAFE_UTF8 ),
			file( '', CAFE_UTF8, [ 0xef, 0xbb, 0xbf ] ),
		] ) {
			expect( decodeGpx( bytes ) ).toEqual( {
				text: expect.stringContaining( '<name>Café</name>' ),
			} );
		}
	} );

	it( 'reads the encoding the file declares', () => {
		for ( const label of [
			'ISO-8859-1',
			'windows-1252',
			"iso-8859-1' standalone='yes",
		] ) {
			const declaration = label.includes( "'" )
				? `<?xml version='1.0' encoding='${ label }'?>`
				: `<?xml version="1.0" encoding="${ label }"?>`;

			expect( decodeGpx( file( declaration, CAFE_LATIN1 ) ) ).toEqual( {
				text: expect.stringContaining( '<name>Café</name>' ),
			} );
		}
	} );

	it( 'reads UTF-16 marked with a byte order mark', () => {
		const text = '<gpx><trk><name>Café</name></trk></gpx>';
		const little = new Uint8Array( 2 + text.length * 2 );

		little.set( [ 0xff, 0xfe ] );
		Array.from( text ).forEach( ( c, i ) => {
			little[ 2 + i * 2 ] = c.charCodeAt( 0 );
		} );

		expect( decodeGpx( little ) ).toEqual( { text } );
	} );

	it( 'refuses bytes that are not valid in the declared encoding', () => {
		expect( decodeGpx( file( '', CAFE_LATIN1 ) ) ).toEqual( {
			problem: { code: 'invalid-bytes', encoding: 'utf-8' },
		} );
	} );

	it( 'refuses an encoding it cannot read', () => {
		expect(
			decodeGpx(
				file( '<?xml version="1.0" encoding="x-unknown"?>', CAFE_UTF8 )
			)
		).toEqual( {
			problem: { code: 'unknown-encoding', encoding: 'x-unknown' },
		} );
	} );
} );
